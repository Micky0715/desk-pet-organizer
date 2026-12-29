#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <d3d11.h>
#include <dxgi1_2.h>
#include <wrl/client.h>
#include <cstring>
#include <cstdint>
#include <algorithm>
#include <vector>

// Optional guest-only recorder. Desktop Duplication supplies the actual
// composed monitor, including layered windows. No application render hooks.
namespace {
    std::vector<unsigned char> prior, desktop;
    HDC dc{};
    HBITMAP dib{};
    HGDIOBJ before{};
    unsigned char *image{};
    bool first=true;
    constexpr int tileW=64,tileH=16;
}

using Microsoft::WRL::ComPtr;
namespace {
    ComPtr<ID3D11Device> dev;
    ComPtr<ID3D11DeviceContext> ctx;
    ComPtr<IDXGIOutputDuplication> dup;
    ComPtr<ID3D11Texture2D> surface;
    int width,height;
}
#define VERIFY_HR(a) do { HRESULT hr=(a); if(FAILED(hr))return hr; }while(false)
extern "C" __declspec(dllexport) void WINAPI FlushDesktop(){
    if(dc&&before)SelectObject(dc,before);
    if(dib)DeleteObject(dib);
    if(dc)DeleteDC(dc);
    image=nullptr;dc=nullptr;dib=nullptr;before=nullptr;
    prior.clear();desktop.clear();first=true;
    surface.Reset();
    dup.Reset();
    ctx.Reset();
    dev.Reset();
    width=height=0;
}
extern "C" __declspec(dllexport) HRESULT WINAPI OpenDesktopOutput(int w,int h) {
    wchar_t user[192]{};
    DWORD len=192;
    if(!GetUserNameW(user,&len)||lstrcmpiW(user,L"TidyPetLab"))return E_ACCESSDENIED;
    if(w<640||h<480||w>4096||h>2400||GetSystemMetrics(SM_CMONITORS)!=1||w!=GetSystemMetrics(SM_CXSCREEN)||h!=GetSystemMetrics(SM_CYSCREEN))return E_INVALIDARG;
    FlushDesktop();
    VERIFY_HR(D3D11CreateDevice(nullptr,D3D_DRIVER_TYPE_HARDWARE,nullptr,D3D11_CREATE_DEVICE_BGRA_SUPPORT,nullptr,0,D3D11_SDK_VERSION,&dev,nullptr,&ctx));
    ComPtr<IDXGIDevice> video;
    VERIFY_HR(dev.As(&video));
    ComPtr<IDXGIAdapter> adapter;
    VERIFY_HR(video->GetAdapter(&adapter));
    ComPtr<IDXGIOutput> display;
    VERIFY_HR(adapter->EnumOutputs(0,&display));
    DXGI_OUTPUT_DESC desc{};
    VERIFY_HR(display->GetDesc(&desc));
    if(!desc.AttachedToDesktop||desc.DesktopCoordinates.right!=w||desc.DesktopCoordinates.bottom!=h)return E_INVALIDARG;
    ComPtr<IDXGIOutput1> display1;
    VERIFY_HR(display.As(&display1));
    VERIFY_HR(display1->DuplicateOutput(dev.Get(),&dup));
    DXGI_OUTDUPL_DESC mode{};
    dup->GetDesc(&mode);
    if(mode.ModeDesc.Format!=DXGI_FORMAT_B8G8R8A8_UNORM||mode.ModeDesc.Width!=UINT(w)||mode.ModeDesc.Height!=UINT(h))return E_UNEXPECTED;
    D3D11_TEXTURE2D_DESC texture{};
    texture.Width=w;texture.Height=h;texture.MipLevels=1;texture.ArraySize=1;
    texture.Format=DXGI_FORMAT_B8G8R8A8_UNORM;
    texture.SampleDesc.Count=1;texture.Usage=D3D11_USAGE_STAGING;texture.CPUAccessFlags=D3D11_CPU_ACCESS_READ;
    VERIFY_HR(dev->CreateTexture2D(&texture,nullptr,&surface));
    BITMAPINFO bi{};
    auto &f=bi.bmiHeader;
    f.biSize=sizeof(f);
    f.biPlanes=1;f.biBitCount=32;f.biWidth=w;f.biHeight=-h;
    dc=CreateCompatibleDC(nullptr);
    dib=CreateDIBSection(dc,&bi,DIB_RGB_COLORS,reinterpret_cast<void**>(&image),nullptr,0);
    if(!dc||!dib||!image)return E_OUTOFMEMORY;
    before=SelectObject(dc,dib);
    try{prior.resize(size_t(w)*h*4);desktop.resize(prior.size());}catch(...){return E_OUTOFMEMORY;}
    width=w;height=h;
    return S_OK;
}


// For the common case (pen stroke, jump, moving file), avoid copying
// the whole 1440p texture over the virtual GPU bus every refresh. The
// surface returned by DXGI is *already* the final, fully composed frame.
// Copy both ends of moves plus every dirty pixel from that same frame.
static RECT damage(const DXGI_OUTDUPL_FRAME_INFO &info) {
    RECT all{0,0,width,height}, r{};
    if(first)return all;
    if(!info.LastPresentTime.QuadPart)return r;
    DXGI_OUTDUPL_MOVE_RECT moved[128]{};
    RECT changed[384]{};
    UINT a=0,b=0;
    if(!info.TotalMetadataBufferSize||
       FAILED(dup->GetFrameMoveRects(sizeof(moved),moved,&a))||
       FAILED(dup->GetFrameDirtyRects(sizeof(changed),changed,&b)))return all;
    for(UINT i=0;i<a/sizeof(*moved);++i){
        auto item=moved[i];
        RECT d=item.DestinationRect;
        UnionRect(&r,&r,&d);
        OffsetRect(&d,item.SourcePoint.x-d.left,item.SourcePoint.y-d.top);
        UnionRect(&r,&r,&d);
    }
    for(UINT i=0;i<b/sizeof(*changed);++i)UnionRect(&r,&r,changed+i);
    if(!IntersectRect(&r,&r,&all))return all;
    return r;
}

static RECT previousPointer{};
static HRESULT readArea(ID3D11Texture2D *texture,RECT r){
    // An optional lab build compares the accelerated backing store byte
    // for byte to the full frame, before drawing the actual pointer.
#ifdef VERIFY_TILE_READER
    ctx->CopyResource(surface.Get(),texture);
#else
    if(IsRectEmpty(&r))return S_OK;
    const D3D11_BOX region{UINT(r.left),UINT(r.top),0,UINT(r.right),UINT(r.bottom),1};
    ctx->CopySubresourceRegion(surface.Get(),0,region.left,region.top,0,texture,0,&region);
#endif
    D3D11_MAPPED_SUBRESOURCE m{};
    VERIFY_HR(ctx->Map(surface.Get(),0,D3D11_MAP_READ,0,&m));
    const auto src=static_cast<const unsigned char*>(m.pData);
    const int pitch=width*4;
    for(int y=r.top;y<r.bottom;y++){
        std::memcpy(desktop.data()+pitch*y+r.left*4,src+m.RowPitch*y+r.left*4,(r.right-r.left)*4);
    }
    HRESULT result=S_OK;
#ifdef VERIFY_TILE_READER
    for(int y=0;y<height;y++)
        if(std::memcmp(desktop.data()+pitch*y,src+m.RowPitch*y,pitch)){result=E_UNEXPECTED;break;}
#endif
    ctx->Unmap(surface.Get(),0);
    return result;
}

// In this VMware guest the pointer plane is missing from Desktop Duplication,
// even when PointerPosition.Visible is false. Sample the live system cursor
// (including its actual hotspot) on cursor-only frames as well.
static RECT cursor(){
    CURSORINFO ci{sizeof(ci)};
    ICONINFO icon{};
    if(!GetCursorInfo(&ci)||!(ci.flags&CURSOR_SHOWING)||!GetIconInfo(ci.hCursor,&icon))return {};
    BITMAP bm{};
    GetObject(icon.hbmColor?icon.hbmColor:icon.hbmMask,sizeof(bm),&bm);
    DrawIconEx(dc,ci.ptScreenPos.x-int(icon.xHotspot),ci.ptScreenPos.y-int(icon.yHotspot),
        ci.hCursor,bm.bmWidth,icon.hbmColor?bm.bmHeight:bm.bmHeight/2,0,nullptr,DI_NORMAL);
    GdiFlush();
    LONG x=ci.ptScreenPos.x-LONG(icon.xHotspot),y=ci.ptScreenPos.y-LONG(icon.yHotspot);
    RECT screen{0,0,width,height},r{x,y,x+bm.bmWidth,y+(icon.hbmColor?bm.bmHeight:bm.bmHeight/2)};
    if(icon.hbmColor)DeleteObject(icon.hbmColor);
    if(icon.hbmMask)DeleteObject(icon.hbmMask);
    IntersectRect(&r,&r,&screen);
    return r;
}

// Lossless BGRA tile deltas. Retain original sample times even when a
// monitor is idle or the machine cannot acquire every display refresh.
extern "C" __declspec(dllexport) int WINAPI CaptureFrame(unsigned char *dst,int cap){
    if(!dup||!surface||!dst||cap<width*height*4+65536)return E_INVALIDARG;
    DXGI_OUTDUPL_FRAME_INFO fi{};
    ComPtr<IDXGIResource> current;
    HRESULT hr=dup->AcquireNextFrame(14,&fi,&current);
    const int pitch=width*4;
    RECT touched=first?RECT{0,0,width,height}:previousPointer;
    if(hr==DXGI_ERROR_WAIT_TIMEOUT){
        if(first)return 0;
    }else{
        if(FAILED(hr))return hr;
        struct Guard{~Guard(){dup->ReleaseFrame();}} frame;
        ComPtr<ID3D11Texture2D> texture;
        VERIFY_HR(current.As(&texture));
        RECT r=damage(fi);
        VERIFY_HR(readArea(texture.Get(),r));
        UnionRect(&touched,&touched,&r);
    }
    // Restore the previous pointer from the pristine desktop before
    // sampling its new position. The DIB persists between frames.
    for(int y=touched.top;y<touched.bottom;++y){
        const int offset=y*pitch+touched.left*4;
        std::memcpy(image+offset,desktop.data()+offset,(touched.right-touched.left)*4);
    }
    previousPointer=cursor();
    UnionRect(&touched,&touched,&previousPointer);
    if(IsRectEmpty(&touched))return 0;
    const int x0=touched.left/tileW*tileW, y0=touched.top/tileH*tileH;
    auto out=dst;
    for(int y=y0;y<touched.bottom;y+=tileH){
        const auto h=std::min(tileH,height-y);
        for(int x=x0;x<touched.right;x+=tileW){
            const auto n=std::min(tileW,width-x)*4;
            const auto offset=y*pitch+x*4;
            bool dirty=first;
            for(int r=0;r<h&&!dirty;r++){
                const int start=offset+pitch*r;
                dirty=std::memcmp(prior.data()+start,image+start,n)!=0;
            }
            if(!dirty)continue;
            if(out-dst+4+n*h>cap)return E_OUTOFMEMORY;
            const uint16_t coords[]{uint16_t(x),uint16_t(y)};
            std::memcpy(out,coords,4);out+=4;
            for(int r=0;r<h;r++){
                const int start=offset+pitch*r;
                std::memcpy(prior.data()+start,image+start,n);
                std::memcpy(out,image+start,n);out+=n;
            }
        }
    }
    first=false;
    return int(out-dst);
}
