from pathlib import Path
from jinja2 import Environment, FileSystemLoader
from weasyprint import CSS, HTML

BASE_DIR = Path(__file__).resolve().parent.parent
TEMPLATE_DIR = BASE_DIR / "templates"
OUTPUT_DIR = BASE_DIR.parent / "generated_pdfs"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

jinja_env = Environment(loader=FileSystemLoader(str(TEMPLATE_DIR)), autoescape=True)


def render_quotation_pdfs(context: dict) -> tuple[str, str]:
    quote_ref = context["quote"]["quote_ref"]
    css = CSS(filename=str(TEMPLATE_DIR / "base_print.css"))

    # 1. Client-Facing Quotation Manuscript
    client_html = jinja_env.get_template("client_quote.html").render(**context)
    client_filename = f"{quote_ref}_CLIENT.pdf"
    client_path = OUTPUT_DIR / client_filename
    HTML(string=client_html, base_url=str(TEMPLATE_DIR)).write_pdf(str(client_path), stylesheets=[css])

    # 2. Engineer's Internal Procurement & Margin Sheet
    internal_html = jinja_env.get_template("internal_cost_sheet.html").render(**context)
    internal_filename = f"{quote_ref}_INTERNAL.pdf"
    internal_path = OUTPUT_DIR / internal_filename
    HTML(string=internal_html, base_url=str(TEMPLATE_DIR)).write_pdf(str(internal_path), stylesheets=[css])

    return client_filename, internal_filename
