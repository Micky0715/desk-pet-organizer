"""Make fresh demo documents in a ZIP. Never read, move or write desktop items."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import argparse
from PIL import Image, ImageDraw

PAPER = "#f9f8f1"
INK = "#204f48"
COLORS = ["#49b491", "#ff8952", "#7ca1de", "#efba50"]


def chart(size, index):
    # Synthetic data only. An actual uncompressed RGB plate gives the
    # single-page illustrated report a predictable and legitimate 8+ MiB.
    image = Image.new("RGB", (size, size), PAPER)
    c = ImageDraw.Draw(image)
    u = size // 100
    c.rounded_rectangle((5*u, 5*u, 95*u, 95*u), u*6, "#ffffff")
    c.rounded_rectangle((12*u, 13*u, 54*u, 17*u), 2*u, INK)
    c.rounded_rectangle((12*u, 20*u, 30*u, 22*u), u, "#cfdfd9")
    for k, height in enumerate([46, 28, 34, 23, 41]):
        x = (13 + k * 16)*u
        top = (82 - (height + index * (k+1) * 7) % 34 - 17) * u
        c.rounded_rectangle((x, top, x + 10*u, 83*u), u*3, COLORS[index])
        c.ellipse((x+3*u, top+3*u, x+7*u, top+7*u), PAPER)
    return image


def report():
    picture = chart(1800, 0).tobytes()
    stream = (b"0.11 0.27 0.23 rg BT /F 28 Tf 44 723 Td (Project notes) Tj ET\n"
              b"BT /F 14 Tf 44 684 Td (A local example report with simulated data.) Tj ET\n"
              b"q 520 0 0 520 44 130 cm /Chart Do Q\n")
    bodies = [b"<< /Type /Catalog /Pages 2 0 R >>",
              b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
              b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R "
              b"/Resources << /XObject << /Chart 6 0 R >> /Font << /F 4 0 R >> >> >>",
              b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
              b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
              b"<< /Type /XObject /Subtype /Image /Width 1800 /Height 1800 /ColorSpace "
              b"/DeviceRGB /BitsPerComponent 8 /Length %d >>\nstream\n" % len(picture)
              + picture + b"\nendstream"]
    pdf = BytesIO(b"")
    pdf.write(b"%PDF-1.4\n%\xff\xff\xff\xff\n")
    table = b"xref\n0 7\n0000000000 65535 f \n"
    for n, obj in enumerate(bodies, start=1):
        table += b"%010d 00000 n \n" % pdf.tell()
        pdf.write(b"%d 0 obj\n" % n + obj + b"\nendobj\n")
    xref = pdf.tell()
    pdf.write(table + b"trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n%d\n" % xref + b"%%EOF\n")
    return pdf.getvalue()


def create(output):
    with ZipFile(output, "x", ZIP_DEFLATED) as z:
        z.writestr("00 项目手册.pdf", report())
        for k in range(4):
            png = BytesIO()
            chart(800, k).save(png, "PNG")
            z.writestr(f"图表 0{k+1}.png", png.getvalue())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", type=Path)
    create(parser.parse_args().zip)
