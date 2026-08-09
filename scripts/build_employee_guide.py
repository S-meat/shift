from pathlib import Path

import qrcode
from PIL import Image
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    Image as RLImage,
    KeepTogether,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf"
TMP = ROOT / "tmp" / "pdfs"
OUT.mkdir(parents=True, exist_ok=True)
TMP.mkdir(parents=True, exist_ok=True)

APP_URL = "https://s-meat.github.io/shift/"
SHEET_URL = "https://docs.google.com/spreadsheets/d/1_jq2tl3Wfx61p-J3EvfeHOQwIh1B5Qo5KP8UCCfPnVQ/edit"
ACCOUNT_URL = "https://accounts.google.com/signup"

pdfmetrics.registerFont(TTFont("Meiryo", r"C:\Windows\Fonts\meiryo.ttc"))
pdfmetrics.registerFont(TTFont("Meiryo-Bold", r"C:\Windows\Fonts\meiryob.ttc"))

INK = colors.HexColor("#151515")
SUB = colors.HexColor("#666666")
LINE = colors.HexColor("#D9D9D9")
PALE = colors.HexColor("#F3F3F1")
BLUE = colors.HexColor("#315F87")
RED = colors.HexColor("#A8463D")
JIS_B5 = (182 * mm, 257 * mm)

styles = getSampleStyleSheet()
base = ParagraphStyle(
    "base", parent=styles["BodyText"], fontName="Meiryo", fontSize=10.4,
    leading=15.5, textColor=INK, wordWrap="CJK", spaceAfter=2.2 * mm,
)
small = ParagraphStyle(
    "small", parent=base, fontSize=8.8, leading=12.5, textColor=SUB,
    spaceAfter=1.2 * mm,
)
tiny = ParagraphStyle(
    "tiny", parent=base, fontSize=7.3, leading=10.5, textColor=SUB,
    wordWrap="CJK", spaceAfter=0,
)
h1 = ParagraphStyle(
    "h1", parent=base, fontName="Meiryo-Bold", fontSize=18.5, leading=24,
    spaceAfter=3.2 * mm,
)
h2 = ParagraphStyle(
    "h2", parent=base, fontName="Meiryo-Bold", fontSize=13.8, leading=19,
    spaceBefore=0.5 * mm, spaceAfter=2.2 * mm,
)
h3 = ParagraphStyle(
    "h3", parent=base, fontName="Meiryo-Bold", fontSize=11.5, leading=16,
    spaceAfter=1.2 * mm,
)
center = ParagraphStyle("center", parent=base, alignment=TA_CENTER)
center_small = ParagraphStyle("center_small", parent=small, alignment=TA_CENTER)
warning = ParagraphStyle(
    "warning", parent=base, fontName="Meiryo-Bold", fontSize=9.3,
    leading=14, textColor=RED, backColor=colors.HexColor("#FFF0EE"),
    borderColor=colors.HexColor("#E2B5AF"), borderWidth=0.6,
    borderPadding=6, spaceBefore=1.5 * mm, spaceAfter=2.2 * mm,
)


def qr(url: str, name: str, size_mm: float = 34) -> RLImage:
    path = TMP / f"{name}.png"
    image = qrcode.make(url).convert("RGB")
    image.save(path, quality=95)
    return RLImage(str(path), width=size_mm * mm, height=size_mm * mm)


def fit_image(path: Path, max_w_mm: float, max_h_mm: float) -> RLImage:
    with Image.open(path) as im:
        w, h = im.size
    scale = min(max_w_mm * mm / w, max_h_mm * mm / h)
    return RLImage(str(path), width=w * scale, height=h * scale)


def step(number: int, title: str, body: str):
    badge = Paragraph(
        f'<font color="#FFFFFF"><b>{number}</b></font>',
        ParagraphStyle("badge", parent=center, fontName="Meiryo-Bold", fontSize=10.5,
                       leading=14, textColor=colors.white, spaceAfter=0),
    )
    content = [Paragraph(title, h3), Paragraph(body, base)]
    t = Table([[badge, content]], colWidths=[10 * mm, None], hAlign="LEFT")
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), INK),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (0, 0), 1.5 * mm),
        ("RIGHTPADDING", (0, 0), (0, 0), 1.5 * mm),
        ("TOPPADDING", (0, 0), (0, 0), 2 * mm),
        ("BOTTOMPADDING", (0, 0), (0, 0), 2 * mm),
        ("LEFTPADDING", (1, 0), (1, 0), 4 * mm),
        ("RIGHTPADDING", (1, 0), (1, 0), 0),
        ("TOPPADDING", (1, 0), (1, 0), 0),
        ("BOTTOMPADDING", (1, 0), (1, 0), 2 * mm),
    ]))
    return t


def section_bar(number: str, title: str):
    p = Paragraph(
        f'<font size="8">{number}</font>&nbsp;&nbsp;<font size="13"><b>{title}</b></font>',
        ParagraphStyle("section", parent=base, fontName="Meiryo-Bold", leading=19,
                       borderColor=INK, borderWidth=0, borderBottomWidth=0.8,
                       borderPadding=(0, 0, 2 * mm, 0), spaceAfter=3 * mm),
    )
    return p


class GuideDoc(BaseDocTemplate):
    pass


def footer(canvas, doc):
    canvas.saveState()
    w, _ = JIS_B5
    canvas.setStrokeColor(LINE)
    canvas.line(12 * mm, 10.5 * mm, w - 12 * mm, 10.5 * mm)
    canvas.setFont("Meiryo", 8)
    canvas.setFillColor(SUB)
    canvas.drawString(12 * mm, 6 * mm, "製造部 1課 ミート 希望休申請 - ミートチーム用ガイド")
    canvas.drawRightString(w - 12 * mm, 6 * mm, f"{doc.page}")
    canvas.restoreState()


def build():
    pdf_path = OUT / "shift-app-employee-guide.pdf"
    doc = GuideDoc(
        str(pdf_path), pagesize=JIS_B5,
        rightMargin=12 * mm, leftMargin=12 * mm,
        topMargin=11 * mm, bottomMargin=16 * mm,
        title="製造部 1課 ミート 希望休申請 使い方ガイド",
        author="株式会社埼玉種畜牧場",
    )
    frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="normal")
    doc.addPageTemplates([PageTemplate(id="guide", frames=[frame], onPage=footer)])

    logo = fit_image(ROOT / "assets" / "saiboku-logo.png", 46, 14)
    app_qr = qr(APP_URL, "app-qr", 32)
    sheet_qr = qr(SHEET_URL, "sheet-qr", 28)
    account_qr = qr(ACCOUNT_URL, "account-qr", 24)
    main_shot = fit_image(ROOT / "output" / "manual" / "app-main-latest.png", 72, 148)
    modal_shot = fit_image(ROOT / "output" / "manual" / "app-time-paid.png", 43, 92)
    app_icon = fit_image(ROOT / "assets" / "app-icon-180.png", 30, 30)

    story = []
    header = Table([[logo, Paragraph("ミートチーム用<br/><font size='9.5' color='#666666'>2026年9月 - 2027年3月</font>", center)]],
                   colWidths=[doc.width - 44 * mm, 44 * mm])
    header.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                                ("ALIGN", (1, 0), (1, 0), "RIGHT")]))
    story += [header, Spacer(1, 4 * mm), Paragraph("製造部　1課　ミート<br/>希望休申請 使い方ガイド", h1)]
    story.append(Paragraph("スマートフォンから、希望休・時間指定・有給をかんたんに申請できます。", base))

    left = [section_bar("01", "アプリを開く"), app_qr,
            Paragraph("希望休申請アプリ", center_small),
            Paragraph(APP_URL, tiny), Spacer(1, 2 * mm),
            Paragraph("QRコードをスマートフォンのカメラで読み取り、表示されたリンクをタップします。", base),
            Paragraph("掲載している画像は、実際に公開中のアプリ画面です。画面上部に青い案内が出た場合は、右上の「×」で閉じて構いません。", small)]
    right = [Paragraph("実際の申請画面", h3), main_shot]
    table = Table([[left, right]], colWidths=[64 * mm, doc.width - 64 * mm], hAlign="LEFT")
    table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (0, 0), 0),
        ("RIGHTPADDING", (0, 0), (0, 0), 5 * mm),
        ("LEFTPADDING", (1, 0), (1, 0), 5 * mm),
        ("RIGHTPADDING", (1, 0), (1, 0), 0),
        ("LINEBEFORE", (1, 0), (1, 0), 0.6, LINE),
    ]))
    story += [table, PageBreak()]

    story += [Paragraph("希望休を申請する", h1),
              Paragraph("申請する月を必ず確認してから入力してください。", base)]
    steps = [
        step(1, "月を選ぶ", "画面右上から、申請する月を選びます。2026年9月から2027年3月まで選択できます。"),
        step(2, "氏名を選ぶ", "「基本情報」の氏名欄をタップし、自分の名前を選びます。"),
        step(3, "希望日を選ぶ", "カレンダーの日付を1回タップすると「希」になります。もう一度タップすると解除できます。"),
        step(4, "時間指定・有給", "日付をすばやく2回タップします。時間指定は開始・終了を入力。有給は「有給」を選ぶと、シフト表へ「有」と反映されます。"),
        step(5, "まとめて設定", "「毎週同じ曜日」は希望休または時間指定を一括設定できます。「期間をまとめて」は連続する期間へ同じ時間を設定します。"),
        step(6, "途中なら保存", "あとで続けるときは、氏名を選んだ状態で「入力内容を保存」をタップします。同じ月と氏名を選ぶと復元されます。"),
        step(7, "提出する", "画面下の「この内容で提出する」をタップすると確認画面が出ます。選んだ日付の一覧を必ず見比べ、間違いがなければもう一度「この内容で提出する」をタップします。送信完了の表示が出れば終了です。"),
    ]
    left_steps = steps[:3] + [
        Paragraph("重要: 入力途中で一度閉じて保存しておきたい場合は、「入力内容を保存」を押してください。保存だけでは提出になりません。", warning),
        Paragraph("再提出すると以前の申請は新しい内容へ置き換わります。修正時は、残したい日も含めてその月の全内容を選び直してください。", warning),
        Paragraph("スマートフォンでは指が隣の日付にずれてタップされることがあります。提出前の確認画面で、選んだ日付がすべて意図した通りか必ず確認してください。", warning),
    ]
    right_steps = [modal_shot] + steps[3:5]
    table2 = Table([[left_steps, right_steps]], colWidths=[72 * mm, doc.width - 72 * mm])
    table2.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (0, 0), 0),
        ("RIGHTPADDING", (0, 0), (0, 0), 5 * mm),
        ("LEFTPADDING", (1, 0), (1, 0), 5 * mm),
        ("RIGHTPADDING", (1, 0), (1, 0), 0),
        ("LINEBEFORE", (1, 0), (1, 0), 0.6, LINE),
    ]))
    story += [table2, PageBreak()]

    finish_table = Table([[steps[5], steps[6]]], colWidths=[doc.width / 2, doc.width / 2])
    finish_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (0, 0), 0),
        ("RIGHTPADDING", (0, 0), (0, 0), 4 * mm),
        ("LEFTPADDING", (1, 0), (1, 0), 4 * mm),
        ("RIGHTPADDING", (1, 0), (1, 0), 0),
        ("LINEBEFORE", (1, 0), (1, 0), 0.6, LINE),
    ]))
    story += [Paragraph("保存・提出・シフトを見る", h1), finish_table,
              Paragraph("パート・アルバイトの方はシフト表を閲覧できます。編集できるのは管理者が指定したメンバーだけです。", base)]
    access_table = Table([
        [sheet_qr, [Paragraph("シフト表（閲覧用）", h2), Paragraph(SHEET_URL, tiny),
                    Paragraph("QRコードまたはURLから開きます。アクセス権がない場合は、管理者へGoogleアカウントのメールアドレスを伝えてください。", base)]],
        [account_qr, [Paragraph("Googleアカウント作成", h2), Paragraph(ACCOUNT_URL, tiny),
                      Paragraph("Googleアカウントを持っていない場合だけ作成します。会社から指定アカウントがある場合は、新しく作らず、そのアカウントを使用してください。", base)]],
    ], colWidths=[38 * mm, doc.width - 38 * mm], rowHeights=[46 * mm, 41 * mm])
    access_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (0, -1), "CENTER"),
        ("BOX", (0, 0), (-1, -1), 0.7, LINE),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, LINE),
        ("BACKGROUND", (0, 0), (0, -1), PALE),
        ("LEFTPADDING", (1, 0), (1, -1), 5 * mm),
        ("RIGHTPADDING", (1, 0), (1, -1), 5 * mm),
    ]))
    story += [access_table, Spacer(1, 5 * mm), section_bar("02", "Googleアカウントの作り方（必要な場合のみ）")]
    account_steps = Table([
        [Paragraph("1", center), Paragraph("QRコードまたは https://accounts.google.com/signup を開きます。", base)],
        [Paragraph("2", center), Paragraph("「アカウントを作成」から「自分用」を選び、氏名などを入力します。", base)],
        [Paragraph("3", center), Paragraph("Gmailアドレスを作るか、画面の案内に従って現在のメールアドレスを使用します。", base)],
        [Paragraph("4", center), Paragraph("電話番号やメールで本人確認し、画面の案内に沿って完了します。", base)],
        [Paragraph("5", center), Paragraph("作成したメールアドレスを管理者へ伝え、シフト表の閲覧権限を付けてもらいます。", base)],
    ], colWidths=[10 * mm, doc.width - 10 * mm])
    account_steps.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (0, -1), INK),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.white),
        ("BOX", (0, 0), (-1, -1), 0.6, LINE),
        ("INNERGRID", (0, 0), (-1, -1), 0.4, LINE),
        ("LEFTPADDING", (1, 0), (1, -1), 4 * mm),
        ("RIGHTPADDING", (1, 0), (1, -1), 4 * mm),
        ("TOPPADDING", (0, 0), (-1, -1), 1.8 * mm),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0.8 * mm),
    ]))
    story += [account_steps, Spacer(1, 4 * mm),
              Paragraph("パスワードや確認コードは、管理者を含め他の人へ教えないでください。", warning),
              Paragraph("困ったときは、申請する月・氏名・日付を確認し、解決しない場合は担当者へ画面を見せて相談してください。", small),
              PageBreak(),
              Paragraph("ホーム画面に追加する", h1),
              Paragraph("最初に一度だけ設定すると、次回からホーム画面の「シフト」アイコンをタップしてアプリを開けます。", base)]

    icon_table = Table([
        [app_icon, [Paragraph("このアイコンが目印です", h2),
                    Paragraph("以前のアイコンが残る場合は、ホーム画面から一度削除し、次の手順で追加し直してください。", base)]],
    ], colWidths=[40 * mm, doc.width - 40 * mm])
    icon_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (0, 0), "CENTER"),
        ("BOX", (0, 0), (-1, -1), 0.7, LINE),
        ("BACKGROUND", (0, 0), (0, 0), PALE),
        ("LEFTPADDING", (1, 0), (1, 0), 5 * mm),
        ("RIGHTPADDING", (1, 0), (1, 0), 5 * mm),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5 * mm),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5 * mm),
    ]))

    iphone_steps = [
        Paragraph("iPhone (Safari)", h2),
        step(1, "アプリを開く", "Safariで希望休申請アプリを開きます。"),
        step(2, "共有をタップ", "画面下の、四角から上向き矢印が出ている共有ボタンをタップします。"),
        step(3, "ホーム画面に追加", "メニューを下へ動かし、「ホーム画面に追加」をタップします。"),
        step(4, "追加する", "名前を確認し、画面右上の「追加」をタップします。"),
    ]
    android_steps = [
        Paragraph("Android (Chrome)", h2),
        step(1, "アプリを開く", "Chromeで希望休申請アプリを開きます。"),
        step(2, "メニューをタップ", "画面右上の「︙」をタップします。"),
        step(3, "ホーム画面に追加", "「ホーム画面に追加」または「アプリをインストール」をタップします。"),
        step(4, "追加する", "名前を確認し、「追加」または「インストール」をタップします。"),
    ]
    device_table = Table([[iphone_steps, android_steps]], colWidths=[doc.width / 2, doc.width / 2])
    device_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (0, 0), 0),
        ("RIGHTPADDING", (0, 0), (0, 0), 4 * mm),
        ("LEFTPADDING", (1, 0), (1, 0), 4 * mm),
        ("RIGHTPADDING", (1, 0), (1, 0), 0),
        ("LINEBEFORE", (1, 0), (1, 0), 0.6, LINE),
    ]))
    story += [Spacer(1, 2.5 * mm), icon_table, Spacer(1, 3.5 * mm), device_table,
              Paragraph("機種やバージョンにより、表示が少し異なることがあります。「ホーム画面に追加」「アプリをインストール」など、近い表示を選んでください。", warning),
              Paragraph("ホーム画面への追加が難しい場合は、このページを担当者へ見せて一緒に設定してください。", small)]

    doc.build(story)
    return pdf_path


if __name__ == "__main__":
    print(build())
