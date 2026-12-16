from odf.opendocument import load
doc = load('C:/Users/Aguinaldo/Downloads/estimativa_dou_2025.ods')
spreadsheet = doc.spreadsheet
# Try to get all elements
print('Type of spreadsheet:', type(spreadsheet))
# Try getting children
children = spreadsheet.childNodes
print('Number of child nodes:', len(children) if children else 0)
for i, child in enumerate(children or []):
    tag = child.tagName if hasattr(child, "tagName") else "no tagName"
    nodeType = child.nodeType if hasattr(child, "nodeType") else "no nodeType"
    print(f'Child {i}: tagName={tag}, nodeType={nodeType}')