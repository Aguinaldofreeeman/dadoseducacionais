from odf.opendocument import load
from odf.style import Style, TableCellProperties

doc = load('C:/Users/Aguinaldo/Downloads/estimativa_dou_2025.ods')
automatic_styles = doc.automaticstyles
styles = doc.styles

def find_props(name):
    for parent in (automatic_styles, styles):
        for st in parent.getElementsByType(Style):
            if st.getAttribute('name') == name:
                props = st.getElementsByType(TableCellProperties)
                for p in props:
                    return dict(p.attributes) if p.attributes else {}
    return None

region_styles = ['ce28', 'ce21', 'ce41', 'ce23', 'ce27', 'ce32', 'ce40']
state_styles = ['ce29', 'ce22', 'ce24', 'ce25', 'ce26', 'ce31', 'ce34', 'ce35']
print("=== Region row styles ===")
for s in region_styles:
    print(f"  {s}: {find_props(s)}")
print("=== State row styles ===")
for s in state_styles:
    print(f"  {s}: {find_props(s)}")
