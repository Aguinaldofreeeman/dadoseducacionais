from odf.opendocument import load
from odf.table import Table, TableRow, TableCell
from odf.style import Style, TableCellProperties

doc = load('C:/Users/Aguinaldo/Downloads/estimativa_dou_2025.ods')

# Collect all styles and check for fill color
from odf.element import Element
automatic_styles = doc.automaticstyles
styles = doc.styles

def find_fill(name):
    # search in automatic styles and styles
    for parent in (automatic_styles, styles):
        for st in parent.getElementsByType(Style):
            if st.getAttribute('name') == name:
                props = st.getElementsByType(TableCellProperties)
                for p in props:
                    return p.getAttribute('fill')
    return None

# List of style names used in region rows vs state rows
region_styles = ['ce28', 'ce21', 'ce41']
state_styles = ['ce29', 'ce22']
print("Region row first-cell styles fill:")
for s in region_styles:
    print(f"  {s}: {find_fill(s)}")
print("State row first-cell styles fill:")
for s in state_styles:
    print(f"  {s}: {find_fill(s)}")
