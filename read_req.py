from docx import Document

doc = Document(r"F:\CLAUDE CODE\yanlvsucai\燕律剪辑要求.docx")
with open("req.txt", "w", encoding="utf-8") as f:
    for para in doc.paragraphs:
        f.write(para.text + "\n")
