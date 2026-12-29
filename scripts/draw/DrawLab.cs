// For an offline VMware test account with synthetic contents ONLY.
// This records an entire monitor. Read README.md before using it.
using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Drawing;
using System.Diagnostics;
using System.Collections.Generic;
using System.Management;
using System.Security.Principal;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

partial class DrawLab {
    [StructLayout(LayoutKind.Sequential)] struct RECT {public int left,top,right,bottom;public override string ToString(){return left+","+top+","+(right-left)+"x"+(bottom-top);}}
    delegate bool EnumProc(IntPtr hwnd,IntPtr l);
    [DllImport("user32.dll")]static extern bool EnumWindows(EnumProc proc,IntPtr lParam);
    [DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out RECT rc);
    [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32.dll")]static extern IntPtr GetAncestor(IntPtr h,int flags);
    [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")]static extern int GetWindowLong(IntPtr h,int index);
    [DllImport("user32.dll")]static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")]static extern uint GetDpiForSystem();
    [DllImport("user32.dll")]static extern bool SetProcessDpiAwarenessContext(IntPtr c);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowTextW(IntPtr h,StringBuilder b,int n);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassNameW(IntPtr h,StringBuilder b,int n);
    [DllImport("user32.dll")]static extern int GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32.dll")]static extern bool SetCursorPos(int x,int y);
    [DllImport("user32.dll")]static extern IntPtr GetDC(IntPtr h);
    [DllImport("user32.dll")]static extern int ReleaseDC(IntPtr h,IntPtr dc);
    [DllImport("gdi32.dll")]static extern bool BitBlt(IntPtr dest,int dx,int dy,int width,int height,IntPtr src,int x,int y,uint op);
    [DllImport("user32.dll")]static extern void mouse_event(uint flags,uint dx,uint dy,uint data,UIntPtr ext);
    [DllImport("user32.dll")]static extern void keybd_event(byte key,byte scan,uint flags,UIntPtr ext);
    static Stopwatch time=Stopwatch.StartNew();
    static string output,stem;
    static string home=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
    static string desktop=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
    static string logDir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"TidyPetDrawEvidence");
    static readonly object gate=new object();
    static void log(object msg){lock(gate) File.AppendAllText(output,string.Format("{0} {1}\r\n",time.ElapsedMilliseconds,msg),new UTF8Encoding(false));}
    static void check(bool flag,string reason){if(!flag)throw new InvalidOperationException(reason);}
    static string text(IntPtr h){StringBuilder s=new StringBuilder(300);GetWindowTextW(h,s,300);return s.ToString();}
    static string cls(IntPtr h){StringBuilder s=new StringBuilder(160);GetClassNameW(h,s,160);return s.ToString();}
    static string proc(IntPtr h){int pid;GetWindowThreadProcessId(h,out pid);try{return Process.GetProcessById(pid).ProcessName;}catch{return "";}}
    static RECT box(IntPtr h){RECT rc;GetWindowRect(h,out rc);return rc;}
    static List<IntPtr> windows(bool visible){
        List<IntPtr> list=new List<IntPtr>();
        EnumWindows((h,l)=>{if(!visible||IsWindowVisible(h)) list.Add(h);return true;},IntPtr.Zero);
        return list;
    }
    static bool pet(IntPtr h){return proc(h).StartsWith("TidyPet",StringComparison.OrdinalIgnoreCase);}
    static List<IntPtr> pets(){return windows(true).Where(h=>cls(h)=="Chrome_WidgetWin_1"&&pet(h)).ToList();}
    static string desc(IntPtr h){return string.Format("{0:X} {1}/{2} {3} {4} dpi={5} style={6:X}",h.ToInt64(),proc(h),cls(h),text(h),box(h),GetDpiForWindow(h),GetWindowLong(h,-20));}
    static void capture(string label){
        Rectangle rc=SystemInformation.VirtualScreen;
        using(Bitmap b=new Bitmap(rc.Width,rc.Height,System.Drawing.Imaging.PixelFormat.Format24bppRgb)){
            using(Graphics g=Graphics.FromImage(b)){
                IntPtr src=GetDC(IntPtr.Zero),dest=g.GetHdc();
                try{check(BitBlt(dest,0,0,b.Width,b.Height,src,rc.X,rc.Y,0x40CC0020),"Cannot capture actual guest display");}
                finally{g.ReleaseHdc(dest);ReleaseDC(IntPtr.Zero,src);}
            }
            b.Save(Path.Combine(logDir,stem+"-"+label+".png"),System.Drawing.Imaging.ImageFormat.Png);
        }
        log("frame "+label);
    }
    static void wait(int ms){Thread.Sleep(ms);}
    static void ready(Func<bool> condition,int ms,string label){var sw=Stopwatch.StartNew();while(!condition()){if(sw.ElapsedMilliseconds>ms)throw new Exception("Timeout "+label);Thread.Sleep(85);}log("PASS "+label);}
    static IntPtr hit(int x,int y){return GetAncestor(WindowFromPoint(new Point(x,y)),2);}
    static void move(int x,int y,int delay=135){check(SystemInformation.VirtualScreen.Contains(x,y),"Point outside desktop");SetCursorPos(x,y);wait(delay);}
    static void mouse(uint f){mouse_event(f,0,0,0,UIntPtr.Zero);}
    static void click(int x,int y,int delay=375,bool right=false){
        glide(x,y,300);
        check(pet(hit(x,y)),"Control no longer in TidyPet");
        log("pointer "+x+","+y+" "+desc(hit(x,y)));
        mouse(right?8u:2u); wait(65);mouse(right?16u:4u);wait(delay);
        log("focus "+desc(GetForegroundWindow()));
    }
    static void guard(){
        var user=Environment.UserName;
        check(user=="TidyPetLab","Non-lab profile");
        check(Environment.MachineName=="TIDYPET-W10"||Environment.MachineName=="TIDYPET-W11","Not the offline VM");
        check(Environment.UserDomainName==Environment.MachineName,"Local test accounts only");
        check(desktop==Path.Combine(home,"Desktop")||desktop==Path.Combine(@"X:\",user,"Desktop"),"Not the disposable desktop");
        check(!new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator),"Test requires a standard user");
        using(var mc=new ManagementObjectSearcher("SELECT Manufacturer FROM Win32_ComputerSystem")){
            var sys=mc.Get().Cast<ManagementObject>().First();
            check(sys["Manufacturer"].ToString().Contains("VMware"),"VMware guest only");
        }
    }
    [DllImport("user32.dll")]static extern bool IsIconic(IntPtr w);
    static double scale(IntPtr h){return GetDpiForWindow(h)/96.0;}
    static IntPtr panel(){return pets().FirstOrDefault(h=>box(h).right-box(h).left>480*scale(h)&&!IsIconic(h)&&!overlay(h));}
    static bool overlay(IntPtr h){return (GetWindowLong(h,-20)&0x08000020)==0x08000020&&box(h).right-box(h).left>400;}
    static IntPtr trip(){return pets().FirstOrDefault(h=>overlay(h));}
    static IntPtr mascot(){return pets().FirstOrDefault(h=>Math.Abs((box(h).right-box(h).left)/scale(h)-220)<3);}
    static Point grip(IntPtr h){
        check(h!=IntPtr.Zero,"No desktop character");
        RECT b=box(h);return new Point((b.left+b.right)/2,b.bottom-(int)Math.Round(84*scale(h)));
    }
    static AutomationElement element(string selector){
        IntPtr w=panel();if(w==IntPtr.Zero)return null;
        try{
            var root=AutomationElement.FromHandle(w);
            bool code=selector.StartsWith("#");
            bool fuzzy=selector.StartsWith("~");
            string value=code||fuzzy?selector.Substring(1):selector;
            Condition query=fuzzy?Condition.TrueCondition:(Condition)new PropertyCondition(code?AutomationElement.AutomationIdProperty:AutomationElement.NameProperty,value);
            var controls=root.FindAll(TreeScope.Descendants,query);
            foreach(AutomationElement el in controls){
                var c=el.Current;
                if(fuzzy&&!c.Name.Contains(value))continue;
                if(c.IsOffscreen||c.BoundingRectangle.IsEmpty||c.BoundingRectangle.Height<1||c.BoundingRectangle.Width<1)continue;
                if(!code&&c.ControlType!=ControlType.Button&&c.ControlType!=ControlType.CheckBox&&c.ControlType!=ControlType.ComboBox&&c.ControlType!=ControlType.RadioButton&&c.ControlType!=ControlType.TabItem)continue;
                if(!c.IsEnabled)continue;
                return el;
            }
        }catch(ElementNotAvailableException){}
        return null;
    }
    static AutomationElement find(string selector,int timeout=18000){
        AutomationElement el=null;
        ready(()=>{el=element(selector);return el!=null;},timeout,"control "+selector);
        return el;
    }
    static Point center(AutomationElement el){
        var b=el.Current.BoundingRectangle;
        return new Point((int)(b.X+b.Width/2),(int)(b.Y+b.Height/2));
    }
    static void press(string which,int pause=400){
        Point p=center(find(which));
        check(hit(p.X,p.Y)==panel(),"Blocked control "+which+" by "+desc(hit(p.X,p.Y)));
        click(p.X,p.Y,pause);
    }
    static Recorder recording;
    static readonly string kit=AppDomain.CurrentDomain.BaseDirectory;
    [DllImport("winmm.dll")]static extern uint timeBeginPeriod(uint ms);
    [DllImport("winmm.dll")]static extern uint timeEndPeriod(uint ms);
    [DllImport("user32.dll")]static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int width,int height,uint flags);
    [DllImport("user32.dll")]static extern bool ShowWindow(IntPtr h,int cmd);
    static int rn(double value){return (int)Math.Round(value);}
    static void glide(int x,int y,int ms=250){
        var p=Cursor.Position;
        var sw=Stopwatch.StartNew();
        double dx=x-p.X,dy=y-p.Y;
        if(dx*dx+dy*dy>1){
            while(sw.ElapsedMilliseconds<ms){
                double f=sw.Elapsed.TotalMilliseconds/ms;
                double t=f*f*(3-2*f);
                move(p.X+rn(dx*t+dy*.029*Math.Sin(Math.PI*t)),p.Y+rn(dy*t-dx*.029*Math.Sin(Math.PI*t)),9);
            }
        }
        move(x,y,45);
    }
    static void mousePath(Point[] line,int ms,IntPtr window){
        var p=line[0];
        var lens=new List<double>{0};
        for(int i=1;i<line.Length;i++){
            double dx=line[i].X-line[i-1].X,dy=line[i].Y-line[i-1].Y;
            lens.Add(lens.Last()+Math.Sqrt(dx*dx+dy*dy));
        }
        var distance=lens.Last();
        glide(p.X,p.Y,ms==420?260:180);
        check(window!=IntPtr.Zero&&hit(p.X,p.Y)==window,"Input outside the requested app");
        mouse(2);wait(40);
        try{
            var sw=Stopwatch.StartNew();
            int j=1;
            while(sw.ElapsedMilliseconds<ms&&distance>0){
                double t=sw.Elapsed.TotalMilliseconds/ms;
                double u=distance*(.72*t+.28*t*t*(3-2*t));
                while(j<line.Length-1&&lens[j]<u)j++;
                var a=line[j-1];var b=line[j];
                double f=Math.Min(1,(u-lens[j-1])/Math.Max(.01,lens[j]-lens[j-1]));
                move(rn(a.X+(b.X-a.X)*f),rn(a.Y+(b.Y-a.Y)*f),10);
            }
            move(line.Last().X,line.Last().Y,58);
        }finally{mouse(4);}
        wait(65);
    }
    static void brushWidth(int value){
        var slider=find("#brushSize");
        object p;
        if(slider.TryGetCurrentPattern(RangeValuePattern.Pattern,out p)){
            var range=(RangeValuePattern)p;
            if(range.Current.Value!=value)range.SetValue(value);
            ready(()=>range.Current.Value==value,2200,"brush "+value);
        }else throw new Exception("Missing brush slider");
    }
    static string colour="2f2622",tool="brush";
    static int width=10;
    static void sketch(string role){
        string group=null;
        int strokes=0;
        var c=find("#draw").Current;
        var board=c.BoundingRectangle;
        check(c.Name.Contains("透明画布")&&board.Width>65&&Math.Abs(board.Width-board.Height)<2,"Use TidyPet drawing board");
        log("board "+board);
        var page=panel();
        foreach(var source in File.ReadAllLines(Path.Combine(kit,"strokes.txt"),Encoding.UTF8)){
            var line=source.Trim();
            if(line==""||line.StartsWith("//"))continue;
            if(line.StartsWith("[")){group=line.Trim('[',']');continue;}
            if(group!=role)continue;
            var fields=line.Split(' ');
            string action=fields[0];
            if(action=="brush"||action=="fill"||action=="eraser"){
                if(tool!=action){
                    press(action=="brush"?"画笔":action=="eraser"?"橡皮":"填充",110);tool=action;
                }
                if(colour!=fields[1]&&action!="eraser"){
                    press("颜色 #"+fields[1],95);colour=fields[1];
                }
                if(fields.Length==3&&int.Parse(fields[2])!=width){
                    width=int.Parse(fields[2]);brushWidth(width);
                }
            }else if(action=="mark"){
                log("MARK "+fields[1]);wait(160);
            }else{
                var points=new List<Point>();
                double length=0;
                foreach(var pair in fields.Skip(action=="slow"?1:0)){
                    var xy=pair.Split(',').Select(int.Parse).ToList();
                    check(xy.Count==2&&xy.All(n=>n>=0&&n<480),"Outside canvas");
                    var q=new Point(rn(board.Left+xy[0]*board.Width/480),rn(board.Top+xy[1]*board.Height/480));
                    if(points.Count!=0)length+=Math.Sqrt(Math.Pow(q.X-points.Last().X,2)+Math.Pow(q.Y-points.Last().Y,2));
                    points.Add(q);
                }
                int ms=action=="slow"?420:Math.Max(75,rn(length*480/board.Width*2.15));
                check(GetForegroundWindow()==page,"Interrupted drawing");
                log("stroke "+strokes+" "+points.First()+" ... "+points.Last()+" "+ms);
                mousePath(points.ToArray(),ms,page);
                strokes++;
            }
        }
        check(strokes>0,"Unknown drawing");
        log("MARK end-sketch "+role+" "+strokes);
        wait(220);
    }
    static void census(string label){
        var procs=Process.GetProcesses().Where(p=>p.ProcessName.StartsWith("TidyPet",StringComparison.OrdinalIgnoreCase)).ToList();
        log(String.Format("MEM {0} tasks={1} private={2} working={3} windows={4} handles={5}",label,procs.Count,
            procs.Sum(p=>p.PrivateMemorySize64),procs.Sum(p=>p.WorkingSet64),pets().Count,procs.Sum(p=>p.HandleCount)));
        foreach(var p in procs)p.Dispose();
        foreach(var h in pets())log("HWND "+desc(h));
    }
    static void birth(string label,bool twice=false){
        census("before-"+label);
        var p=center(find("#go"));
        check(hit(p.X,p.Y)==panel(),"Blocked launch");
        glide(p.X,p.Y,430);
        wait(145);
        log("MARK go "+label+" "+p);
        mouse(2);wait(88);mouse(4);
        if(twice){wait(52);mouse(2);wait(63);mouse(4);}
        glide(p.X+(int)(320*scale(panel())),p.Y-(int)(47*scale(panel())),330);
        ready(()=>trip()!=IntPtr.Zero,9000,"birth layer");
        var flight=trip();
        int style=GetWindowLong(flight,-20);
        check((style&0x08080020)==0x08080020,"Layer must be transparent, click-through and non-activating");
        check(GetForegroundWindow()==panel(),"Editor lost focus");
        log("MARK flight "+desc(flight));
        wait(510);
        census("during-"+label);
        ready(()=>!IsWindowVisible(flight),5200,"birth layer gone");
        ready(()=>mascot()!=IntPtr.Zero,7500,"active pet");
        wait(510);
        census("after-"+label);
        check(pets().Count(h=>Math.Abs((box(h).right-box(h).left)/scale(h)-220)<3)==1,"Duplicate pet");
        var m=mascot();var q=grip(m);
        var rect=box(m);var wa=Screen.FromHandle(m).WorkingArea;
        check(rect.left>=wa.Left-2&&rect.top>=wa.Top-2&&rect.bottom<=wa.Bottom+2&&rect.right<=wa.Right+2,"Outside work area");
        check(hit(q.X,q.Y)==m,"The drawing does not accept clicks");
        log("MARK ready "+label+" "+q);
    }
    static string safeName(string value){
        check(System.Text.RegularExpressions.Regex.IsMatch(value,"^[a-z0-9-]{1,48}$"),"Use a new lowercase take name");
        return value;
    }
    static void finish(){
        if(recording==null)return;
        var r=recording;recording=null;
        r.Dispose();
    }
    static void interact(int dx,int dy){
        var m=mascot();var q=grip(m);
        glide(q.X,q.Y,440);
        check(hit(q.X,q.Y)==m,"Not a pet pixel");
        log("MARK interact "+q);
        if(dx==0&&dy==0){
            mouse(2);wait(78);mouse(4);wait(380);
        }else{
            mousePath(new[]{q,new Point(q.X+dx,q.Y+dy)},670,m);
            wait(320);
            var b=grip(m);
            log("drag grip "+q+" -> "+b+" requested "+dx+","+dy);
            check(Math.Abs(b.X-q.X-dx)<=4&&Math.Abs(b.Y-q.Y-dy)<=4,"Drag drift");
        }
    }
    // Test aborts and interruption leave the existing pet usable.
    static void interrupt(string mode){
        press("#go",60);
        ready(()=>trip()!=IntPtr.Zero,9000,"birth window");
        wait(750);
        var w=panel();
        check(w!=IntPtr.Zero&&w==GetForegroundWindow(),"Only interrupt the drawing editor");
        if(mode=="cancel"){
            keybd_event(27,0,0,UIntPtr.Zero);wait(40);keybd_event(27,0,2,UIntPtr.Zero);
        }else if(mode=="blur"){
            var area=Screen.FromHandle(w).WorkingArea;
            int x=area.Right-42,y=area.Top+52;
            if(hit(x,y)==w)x=area.Left+30;
            check(proc(hit(x,y))=="explorer","Focus a free area of the lab desktop");
            glide(x,y,190);mouse(2);wait(78);mouse(4);
        }else if(mode=="close"){
            keybd_event(18,0,0,UIntPtr.Zero);wait(50);
            keybd_event(115,0,0,UIntPtr.Zero);wait(50);
            keybd_event(115,0,2,UIntPtr.Zero);keybd_event(18,0,2,UIntPtr.Zero);
        }else throw new Exception("Invalid interruption");
        ready(()=>trip()==IntPtr.Zero,4500,"disposed transition");
        wait(470);
    }
    static void rangeValue(string name,int val){
        object p;
        check(find("#"+name).TryGetCurrentPattern(RangeValuePattern.Pattern,out p),"Range not available");
        var r=(RangeValuePattern)p;r.SetValue(val);ready(()=>r.Current.Value==val,2200,"setting "+name);
    }
    static void inspectFiles(string phase){
        var received=Path.Combine(desktop,"桌宠整理");
        bool moved=phase=="filed";
        check(moved||phase=="original","Expected film check");
        check(Directory.Exists(received),"Expected the lab's archive folder");
        foreach(var file in new []{"00 项目手册.pdf","图表 01.png","图表 02.png","图表 03.png","图表 04.png"}){
            bool original=File.Exists(Path.Combine(desktop,file));
            var inArchive=Directory.GetFiles(received,file,SearchOption.AllDirectories);
            check(original!=moved&&inArchive.Length==(moved?1:0),"File is not at its expected location");
            var path=moved?inArchive[0]:Path.Combine(desktop,file);
            using(var h=System.Security.Cryptography.SHA256.Create())
            using(var stream=File.OpenRead(path))
                log("FILE "+phase+" "+path+" "+stream.Length+" "+BitConverter.ToString(h.ComputeHash(stream)).Replace("-",""));
        }
    }
    static void execute(string arg){
        log("step "+arg);
        var p=arg.Split(':');
        switch(p[0]){
            case "record":
                check(recording==null,"Already recording");
                recording=new Recorder(stem+"-"+safeName(p[1]));
                wait(500);break;
            case "end":finish();break;
            case "wait":wait(Math.Min(45000,Math.Abs(int.Parse(p[1]))));break;
            case "mark":log("MARK "+p[1]);break;
            case "draw":sketch(p[1]);break;
            case "files":inspectFiles(p[1]);break;
            case "interrupt":interrupt(p[1]);break;
            case "range":rangeValue(p[1],int.Parse(p[2]));break;
            case "blank":check(element("#draw")!=null&&element("#go")==null&&element("#saveDrawing")==null,"Blank drawing must not be usable");break;
            case "dismiss":{
                check(GetForegroundWindow()==panel(),"Close only TidyPet");
                keybd_event(18,0,0,UIntPtr.Zero);keybd_event(115,0,0,UIntPtr.Zero);
                wait(65);keybd_event(115,0,2,UIntPtr.Zero);keybd_event(18,0,2,UIntPtr.Zero);wait(680);break;
            }
            case "birth":birth(p[1]);break;
            case "double":birth(p[1],true);break;
            case "photo":capture(safeName(p[1]));break;
            case "enable":find(p[1],35000);break;
            case "readypet":ready(()=>mascot()!=IntPtr.Zero,26000,"pet visible");wait(450);break;
            case "readypanel":ready(()=>panel()!=IntPtr.Zero,26000,"panel visible");wait(850);break;
            case "monitor":census(p[1]);break;
            case "point":glide(int.Parse(p[1]),int.Parse(p[2]),350);break;
            case "touch":interact(0,0);break;
            case "drag":interact(int.Parse(p[1]),int.Parse(p[2]));break;
            case "edge":{
                var w=panel();
                check(w!=IntPtr.Zero,"Find a TidyPet panel");
                var b=box(w);
                var area=Screen.FromHandle(w).WorkingArea;
                var x=p[1]=="left"?area.Left:area.Right-b.right+b.left;
                check(SetWindowPos(w,IntPtr.Zero,x,area.Y+16,0,0,0x15),"Move panel");
                wait(600);break;
            }
            case "screen":{
                var w=panel();
                var dst=Screen.AllScreens.Single(s=>s.Primary==(p[1]=="primary"));
                var r=dst.WorkingArea;
                check(w!=IntPtr.Zero,"Open editor on a real monitor");
                ShowWindow(w,9);wait(450);
                for(int i=0;i<2;i++){
                    var a=box(w);int wid=Math.Min(a.right-a.left,r.Width),hei=Math.Min(a.bottom-a.top,r.Height);
                    check(SetWindowPos(w,IntPtr.Zero,r.Left+(r.Width-wid)/2,r.Top+(r.Height-hei)/2,wid,hei,0x14),"Put editor on selected monitor");
                    wait(800);
                }
                check(Screen.FromHandle(w).DeviceName==dst.DeviceName,"Expected monitor");
                log("screen "+dst.DeviceName+" work="+r+" "+desc(w));
                break;
            }
            case "maximize":{
                var w=panel();
                check(w!=IntPtr.Zero,"TidyPet main window expected");
                ShowWindow(w,3);wait(750);break;
            }
            case "trip":{
                ready(()=>trip()!=IntPtr.Zero,45000,"receipt overlay");
                log("MARK delivery "+desc(trip()));
                census("replay");
                break;
            }
            case "settled":
                ready(()=>trip()==IntPtr.Zero,15000,"No overlay");
                wait(300);break;
            case "board":
                press("画一只",490);
                if(element("#draw")==null){
                    wait(640);
                    if(element("#draw")==null){log("retry board tab after modal");press("画一只",620);}
                }
                find("#draw");
                width=10;colour="2f2622";tool="brush";break;
            case "check":{
                var area=SystemInformation.VirtualScreen;
                log("display "+area+" dpi="+GetDpiForSystem());
                census("check");
                break;
            }
            default:press(arg,260);break;
        }
    }
    [STAThread]static int Main(string[] args){
        SetProcessDpiAwarenessContext((IntPtr)(-4));
        try{
            if(args.Length<3||args[0]!="--disposable-vm")return 2;
            guard();
            Directory.CreateDirectory(logDir);
            stem=safeName(args[1]);output=Path.Combine(logDir,stem+".txt");
            check(!File.Exists(output),"Take already exists");
            timeBeginPeriod(1);
            try{
                // An unattended VMware console can start in touch mode.
                // A real relative movement restores the standard mouse cursor.
                mouse_event(1,2,2,0,UIntPtr.Zero);wait(90);
                log("Draw to Life · mouse and desktop only");
                foreach(var arg in args.Skip(2))execute(arg);
                finish();log("PASS");return 0;
            }catch(Exception e){
                log("FAIL "+e);
                capture("failed");return 1;
            }finally{finish();timeEndPeriod(1);}
        }catch{return 2;}
    }
}
