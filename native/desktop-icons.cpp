// TidyPet desktop bridge. Each invocation talks to the real desktop shell view
// in a short-lived STA. Never change Explorer view flags, selection or sort order.
#define UNICODE
#define _UNICODE
#define NOMINMAX
#include <windows.h>
#include <shlobj.h>
#include <shlguid.h>
#include <exdisp.h>
#include <wrl/client.h>
#include <algorithm>
#include <iostream>
#include <memory>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
using Microsoft::WRL::ComPtr;
using std::string;
using std::wstring;
using std::vector;

namespace {
struct FreeTask { void operator()(void* p) const { CoTaskMemFree(p); } };
using Pidl = std::unique_ptr<ITEMID_CHILD, FreeTask>;

void check(HRESULT hr, const char* step) {
    if (hr != S_OK) {
        std::ostringstream msg;
        msg << step << " 0x" << std::hex << static_cast<unsigned long>(hr);
        throw std::runtime_error(msg.str());
    }
}

void writeString(std::ostream& out, const wstring& s) {
    const char hex[] = "0123456789abcdef";
    out << '"';
    for (wchar_t c : s) {
        if (c >= 32 && c < 127 && c != '"' && c != '\\') out << static_cast<char>(c);
        else out << "\\u" << hex[c>>12] << hex[(c>>8)&15] << hex[(c>>4)&15] << hex[c&15];
    }
    out << '"';
}

struct Monitor { wstring device; RECT work; };
BOOL CALLBACK visitMonitor(HMONITOR handle, HDC, LPRECT, LPARAM data) {
    MONITORINFOEXW info{};
    info.cbSize = sizeof info;
    if (!GetMonitorInfoW(handle, &info)) return FALSE;
    auto& monitors = *reinterpret_cast<vector<Monitor>*>(data);
    monitors.push_back({ info.szDevice, info.rcWork });
    return TRUE;
}

struct Icon { wstring key; POINT pos; Pidl pidl; bool directory; };

ComPtr<IShellView> desktopView() {
    ComPtr<IShellWindows> windows;
    check(CoCreateInstance(CLSID_ShellWindows, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&windows)), "shell");
    VARIANT loc{}, empty{};
    loc.vt = VT_I4;
    loc.lVal = CSIDL_DESKTOP;
    long hwnd = 0;
    ComPtr<IDispatch> dispatch;
    check(windows->FindWindowSW(&loc,&empty,SWC_DESKTOP,&hwnd,SWFO_NEEDDISPATCH,&dispatch),"desktop");
    ComPtr<IServiceProvider> services;
    check(dispatch.As(&services), "services");
    ComPtr<IShellBrowser> browser;
    check(services->QueryService(SID_STopLevelBrowser, IID_PPV_ARGS(&browser)), "browser");
    ComPtr<IShellView> view;
    check(browser->QueryActiveShellView(&view), "active view");
    return view;
}

vector<Icon> enumerate(IFolderView2* folder) {
    int count = 0;
    check(folder->ItemCount(SVGIO_ALLVIEW,&count), "item count");
    if (count < 0 || count > 20000) throw std::runtime_error("item limit");
    vector<Icon> icons;
    icons.reserve(count);
    for (int i=0;i<count;i++) {
        PITEMID_CHILD child = nullptr;
        check(folder->Item(i,&child), "item");
        Pidl pidl(reinterpret_cast<ITEMID_CHILD*>(child));
        POINT pt{};
        check(folder->GetItemPosition(child, &pt), "position");
        // The Desktop is the namespace root. Parsing names distinguish user
        // vs public shortcuts, hidden extensions and virtual shell objects.
        PWSTR name = nullptr;
        check(SHGetNameFromIDList(child, SIGDN_DESKTOPABSOLUTEPARSING, &name), "parsing name");
        std::unique_ptr<wchar_t,FreeTask> freeName(name);
        if (!name || !*name) throw std::runtime_error("missing id");
        const DWORD attrs = name[0]==L':' ? INVALID_FILE_ATTRIBUTES : GetFileAttributesW(name);
        icons.push_back({name,pt,std::move(pidl),
            attrs!=INVALID_FILE_ATTRIBUTES && (attrs & FILE_ATTRIBUTE_DIRECTORY)!=0});
    }
    int again = 0;
    check(folder->ItemCount(SVGIO_ALLVIEW,&again), "final count");
    if (again != count) throw std::runtime_error("changed");
    std::sort(icons.begin(),icons.end(),[](const Icon& a,const Icon& b){return a.key<b.key;});
    for (size_t i=1;i<icons.size();i++) {
        if (icons[i-1].key == icons[i].key) throw std::runtime_error("ambiguous id");
    }
    return icons;
}

int run(bool writing, bool permuting, bool geometryOnly) {
    auto view = desktopView();
    ComPtr<IFolderView2> folder;
    check(view.As(&folder),"folder view");
    HWND hwnd = nullptr;
    check(view->GetWindow(&hwnd), "window");
    POINT origin{}, spacing{};
    if (!ClientToScreen(hwnd,&origin)) throw std::runtime_error("view origin");
    if (folder->GetSpacing(&spacing)!=S_OK || spacing.x<=0 || spacing.y<=0)
        check(folder->GetDefaultSpacing(&spacing), "spacing");
    DWORD flags = 0;
    check(folder->GetCurrentFolderFlags(&flags), "flags");
    HRESULT autoArrange = folder->GetAutoArrange();
    if (FAILED(autoArrange)) check(autoArrange,"arrangement");
    bool automatic = autoArrange==S_OK || (flags & FWF_AUTOARRANGE);
    // Explorer may expose the complete icon list even while "Show desktop
    // icons" is unchecked. Query the setting without changing it.
    SHELLSTATE state{};
    SHGetSetSettings(&state, SSF_HIDEICONS, FALSE);
    HWND list = FindWindowExW(hwnd, nullptr, L"SysListView32", nullptr);
    bool hidden = state.fHideIcons || (flags & FWF_NOICONS) || !IsWindowVisible(hwnd) ||
                  (list && !IsWindowVisible(list));
    FOLDERVIEWMODE mode{};
    int iconSize = 0;
    check(folder->GetViewModeAndIconSize(&mode, &iconSize),"view mode");
    if (geometryOnly) {
        // Read only occupied coordinates for a drawing's landing. No paths,
        // icon identities, attributes, thumbnails or position-write token.
        int count=0;
        if (!hidden) check(folder->ItemCount(SVGIO_ALLVIEW,&count), "item count");
        if (count<0 || count>1200) throw std::runtime_error("item limit");
        std::ostringstream points;
        points << '[';
        const int radius=std::clamp(iconSize,16,256)/2;
        for (int i=0;i<count;++i) {
            PITEMID_CHILD id=nullptr;
            check(folder->Item(i,&id), "item");
            Pidl child(reinterpret_cast<ITEMID_CHILD*>(id));
            POINT pt{};
            check(folder->GetItemPosition(id,&pt),"position");
            if(i)points << ',';
            points << '[' << pt.x+origin.x+radius << ',' << pt.y+origin.y+radius << ']';
        }
        std::cout << points.str() << "]\n";
        return 0;
    }
    PWSTR desktop = nullptr;
    check(SHGetKnownFolderPath(FOLDERID_Desktop,KF_FLAG_DONT_VERIFY,nullptr,&desktop),"desktop path");
    std::unique_ptr<wchar_t,FreeTask> freeDesktop(desktop);
    vector<Monitor> screens;
    if (!EnumDisplayMonitors(nullptr,nullptr,visitMonitor,reinterpret_cast<LPARAM>(&screens)) || screens.empty())
        throw std::runtime_error("monitors");
    std::sort(screens.begin(),screens.end(),[](const Monitor& a,const Monitor& b){return a.device<b.device;});
    std::ostringstream out;
    out << "{\"desktop\":";
    writeString(out, desktop);
    out << ",\"hidden\":" << (hidden?"true":"false");
    out << ",\"automatic\":" << (automatic?"true":"false") << ",\"snap\":" << ((flags & FWF_SNAPTOGRID)?"true":"false")
        << ",\"origin\":{\"x\":" << origin.x << ",\"y\":" << origin.y << "}"
        << ",\"dx\":" << spacing.x << ",\"dy\":" << spacing.y
        << ",\"size\":" << iconSize << ",\"mode\":" << mode << ",\"screens\":[";
    for (size_t i=0;i<screens.size();i++) {
        auto& s = screens[i];
        OffsetRect(&s.work, -origin.x, -origin.y);
        if (i) out << ',';
        out << "{\"id\":";
        writeString(out,s.device);
        out << ",\"left\":" << s.work.left << ",\"top\":" << s.work.top
            << ",\"right\":" << s.work.right << ",\"bottom\":" << s.work.bottom << '}';
    }
    out << "],\"icons\":[";
    auto icons = enumerate(folder.Get());
    for (size_t i=0;i<icons.size();i++) {
        if (i) out << ',';
        out << "{\"key\":";
        writeString(out,icons[i].key);
        out << ",\"directory\":" << (icons[i].directory?"true":"false")
            << ",\"x\":" << icons[i].pos.x << ",\"y\":" << icons[i].pos.y << '}';
    }
    out << "]}";
    if (!writing) {
        std::cout << out.str() << '\n';
        return 0;
    }

    // Compare-and-set: never apply stale indices if Explorer or the user made
    // any changes since the planner saw this exact, deterministically sorted view.
    string expected;
    if (!std::getline(std::cin,expected) || expected!=out.str()) throw std::runtime_error("changed");
    if (automatic) throw std::runtime_error("auto arrange");
    vector<PCUITEMID_CHILD> ids;
    vector<POINT> points;
    vector<bool> seen(icons.size());
    // A snapped, overfull Explorer view may already occupy whole columns to
    // the right of the monitor. Restore their previous owners only for an
    // exact permutation of existing cells. Ordinary writes cannot use these.
    std::map<std::pair<LONG,LONG>, int> balance;
    if (permuting && (screens.size()!=1 || !(flags & FWF_SNAPTOGRID)))
        throw std::runtime_error("grid required");
    size_t index;
    POINT pt{};
    string line;
    while (std::getline(std::cin,line)) {
        std::istringstream in(line);
        if (!(in>>index>>pt.x>>pt.y) || index>=icons.size() || seen[index])
            throw std::runtime_error("invalid target");
        bool visible = false;
        for (auto& s:screens) {
            // Overfull desktops can have a final column partly beyond the
            // work area. Preserve recorded edge cells when undoing a batch.
            if (pt.x >= s.work.left-spacing.x/2 && pt.x < s.work.right+spacing.x &&
                pt.y >= s.work.top-spacing.y/2 && pt.y < s.work.bottom+spacing.y) visible = true;
        }
        if (permuting) {
            const auto& work = screens.front().work;
            if (!visible && (pt.x < work.right || pt.y < work.top || pt.y >= work.bottom))
                throw std::runtime_error("outside work area");
            const auto& previous = icons[index].pos;
            ++balance[{previous.x,previous.y}];
            --balance[{pt.x,pt.y}];
        } else if (!visible) throw std::runtime_error("outside work area");
        seen[index]=true;
        ids.push_back(icons[index].pidl.get());
        points.push_back(pt);
    }
    if (ids.empty()) throw std::runtime_error("empty plan");
    for (const auto& item : balance)
        if (item.second != 0) throw std::runtime_error("not a permutation");
    check(folder->SelectAndPositionItems(static_cast<UINT>(ids.size()),ids.data(),points.data(),SVSI_POSITIONITEM),"position items");
    std::cout << "ok\n";
    return 0;
}
}

int main(int argc,char** argv) {
    if (argc!=2) return 2;
    const string command=argv[1];
    if (command!="read" && command!="spaces" && command!="write" && command!="permute") return 2;
    auto setDpi = reinterpret_cast<decltype(&SetProcessDpiAwarenessContext)>(
        GetProcAddress(GetModuleHandleW(L"user32.dll"),"SetProcessDpiAwarenessContext"));
    if (!setDpi || !setDpi(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)) SetProcessDPIAware();
    if (FAILED(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED))) return 3;
    int result = 1;
    try { result = run(command=="write"||command=="permute",command=="permute",command=="spaces"); }
    catch (const std::exception& e) { std::cerr << e.what() << '\n'; }
    CoUninitialize();
    return result;
}
