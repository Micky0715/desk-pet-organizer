using System;
using System.IO;
using System.IO.Compression;
using System.Runtime.InteropServices;
using System.Threading;
using System.Collections.Concurrent;
using System.Windows.Forms;
using System.Diagnostics;

partial class DrawLab {
    [DllImport("TidyCapture.dll")] static extern int OpenDesktopOutput(int width,int height);
    [DllImport("TidyCapture.dll")] static extern int CaptureFrame([Out] byte[] pixels,int size);
    [DllImport("TidyCapture.dll")] static extern void FlushDesktop();

    // Separated capture and Deflate workers. Do not slow the input clock or
    // hide a missed sample by synthesizing new intermediate frames.
    class Recorder : IDisposable {
        volatile bool closing;
        readonly BlockingCollection<byte[]> pending=new BlockingCollection<byte[]>(6);
        readonly ManualResetEvent start=new ManualResetEvent(false);
        readonly Thread grab,compress;
        readonly string path;
        readonly int width,height;
        int frames;
        long bytes;
        int changes;
        Exception failure;
        readonly Stopwatch stamp=Stopwatch.StartNew();

        public Recorder(string name){
            guard();
            var r=SystemInformation.VirtualScreen;
            check(Screen.AllScreens.Length==1&&r.X==0&&r.Y==0,"Recording requires one primary screen");
            width=r.Width;height=r.Height;
            path=Path.Combine(logDir,name+".tpv");
            check(!File.Exists(path),"Never overwrite a take");
            compress=new Thread(write);grab=new Thread(captureFrames);
            compress.Start();grab.Start();
            if(!start.WaitOne(12000)){closing=true;throw new Exception("No display sample");}
            if(failure!=null)throw failure;
        }
        void write(){
            try{
                using(var file=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                using(var stream=new GZipStream(file,CompressionLevel.Fastest))
                using(var writer=new BinaryWriter(stream)){
                    writer.Write(180909);
                    writer.Write(width);writer.Write(height);
                    writer.Write(64);writer.Write(16);
                    foreach(var entry in pending.GetConsumingEnumerable())writer.Write(entry);
                }
            }catch(Exception e){failure=e;closing=true;}
        }
        void captureFrames(){
            try{
                var hr=OpenDesktopOutput(width,height);
                check(hr==0,"DXGI unavailable: "+hr.ToString("X8"));
                byte[] buffer=new byte[width*height*4+65536];
                int first=-1;
                while(!closing&&stamp.ElapsedMilliseconds<240000){
                    int size=CaptureFrame(buffer,buffer.Length);
                    int now=(int)stamp.ElapsedMilliseconds;
                    check(size>=0,"Capture error "+size.ToString("X8"));
                    if(first<0&&size==0)continue;
                    if(first<0){first=now;log("first frame "+width+"x"+height);start.Set();}
                    var frame=new byte[8+size];
                    Buffer.BlockCopy(BitConverter.GetBytes(now-first),0,frame,0,4);
                    Buffer.BlockCopy(BitConverter.GetBytes(size),0,frame,4,4);
                    if(size>0){Buffer.BlockCopy(buffer,0,frame,8,size);changes++;}
                    check(pending.TryAdd(frame,3500),"Frame writer unavailable");
                    frames++;bytes+=size;
                }
                check(closing,"Test session exceeded 240s");
            }catch(Exception e){failure=e;}
            finally{start.Set();pending.CompleteAdding();FlushDesktop();}
        }
        public void Dispose(){
            closing=true;
            check(grab.Join(12000)&&compress.Join(24000),"Writer timed out");
            pending.Dispose();start.Dispose();
            if(failure!=null)throw failure;
            check(changes>1,"No display changes");
            log(String.Format("recorded {0} samples, {1} changed, {2} delta bytes in {3} ms",
                frames,changes,bytes,stamp.ElapsedMilliseconds));
        }
    }
}
