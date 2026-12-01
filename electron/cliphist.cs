// Đọc lịch sử bộ nhớ tạm của Windows (Win+V) và in JSON ra stdout (UTF-8):
// { "enabled": bool, "items": [ { "text", "html", "image" (base64), "type" } ] } — tối đa N mục, mới nhất trước.
// Được biên dịch tại máy người dùng bằng csc.exe của .NET Framework (xem electron/main.cjs).
using System;
using System.Text;
using System.Threading;
using Windows.ApplicationModel.DataTransfer;
using Windows.Foundation;
using Windows.Storage.Streams;

static class ClipHist
{
    // Chờ thao tác bất đồng bộ của WinRT (không cần System.Runtime.WindowsRuntime / Windows.winmd gộp).
    static T Wait<T>(IAsyncOperation<T> op)
    {
        var start = DateTime.UtcNow;
        while (op.Status == AsyncStatus.Started)
        {
            if ((DateTime.UtcNow - start).TotalSeconds > 8) throw new TimeoutException();
            Thread.Sleep(5);
        }
        if (op.Status != AsyncStatus.Completed) throw new InvalidOperationException(op.Status.ToString());
        return op.GetResults();
    }

    static string Esc(string s)
    {
        if (s == null) return "null";
        var sb = new StringBuilder("\"");
        foreach (var ch in s)
        {
            switch (ch)
            {
                case '"': sb.Append("\\\""); break;
                case '\\': sb.Append("\\\\"); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (ch < 0x20) sb.AppendFormat("\\u{0:x4}", (int)ch); else sb.Append(ch);
                    break;
            }
        }
        return sb.Append('"').ToString();
    }

    // API bộ nhớ tạm của Windows yêu cầu luồng STA.
    [STAThread]
    static int Main(string[] args)
    {
        int max = args.Length > 0 ? int.Parse(args[0]) : 24;
        var outp = new StringBuilder();
        bool enabled = false;
        try { enabled = Clipboard.IsHistoryEnabled(); } catch { }
        outp.Append("{\"enabled\":").Append(enabled ? "true" : "false").Append(",\"items\":[");
        if (enabled)
        {
            try
            {
                var res = Wait(Clipboard.GetHistoryItemsAsync());
                if (res.Status == ClipboardHistoryItemsResultStatus.Success)
                {
                    int n = 0;
                    foreach (var it in res.Items)
                    {
                        if (n >= max) break;
                        var c = it.Content;
                        string text = "", html = "", image = null, type = "";
                        try { if (c.Contains(StandardDataFormats.Text)) text = Wait(c.GetTextAsync()); } catch { }
                        try { if (c.Contains(StandardDataFormats.Html)) html = Wait(c.GetHtmlFormatAsync()); } catch { }
                        try
                        {
                            if (c.Contains(StandardDataFormats.Bitmap))
                            {
                                var r = Wait(c.GetBitmapAsync());
                                var s = Wait(r.OpenReadAsync());
                                type = s.ContentType;
                                uint size = (uint)s.Size;
                                var reader = new DataReader(s.GetInputStreamAt(0));
                                Wait(reader.LoadAsync(size));
                                var buf = new byte[size];
                                reader.ReadBytes(buf);
                                // Lịch sử thường lưu ảnh dạng BMP (rất nặng): chuyển sang PNG.
                                try
                                {
                                    using (var src = new System.IO.MemoryStream(buf))
                                    using (var img = System.Drawing.Image.FromStream(src))
                                    using (var png = new System.IO.MemoryStream())
                                    {
                                        img.Save(png, System.Drawing.Imaging.ImageFormat.Png);
                                        buf = png.ToArray();
                                        type = "image/png";
                                    }
                                }
                                catch { }
                                image = Convert.ToBase64String(buf);
                            }
                        }
                        catch { }
                        if (text.Length == 0 && image == null) continue;
                        if (n > 0) outp.Append(',');
                        outp.Append("{\"text\":").Append(Esc(text)).Append(",\"html\":").Append(Esc(html))
                            .Append(",\"image\":").Append(Esc(image)).Append(",\"type\":").Append(Esc(type)).Append('}');
                        n++;
                    }
                }
            }
            catch { }
        }
        outp.Append("]}");
        var bytes = Encoding.UTF8.GetBytes(outp.ToString());
        using (var stdout = Console.OpenStandardOutput()) stdout.Write(bytes, 0, bytes.Length);
        return 0;
    }
}
