from unidecode import unidecode
import re, json

digesto_txt_path = '/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto_response.txt'
digesto_txt = open(digesto_txt_path, 'r').read()
digesto_json = json.loads(digesto_txt)
writing = True

docs_before_1950 = 0
docs = 0

if writing: md_file = open('/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto.md', 'w')
else: md_file = None

def classificar_ementa(ementa):
    ementa = unidecode(ementa).lower()

    checks = [
        ("relatorio", "Relatório"),
        ("estatuto", "Estatuto"),
        ("indicacoes", "Indicações"),
        ("indicacao", "Indicações"),
        ("mackenzie", "Mackenzie"),
        ("verba", "Verba"),
        ("executiva", "Executiva"),
        ("orcamento", "Orçamento"),
        ("orcamentaria", "Orçamento"),
        ("orcamentario", "Orçamento"),
        ("estatuto", "Estatuto"),
        ("ump", "UMP"),
        ("upa", "UPA"),
        ("saf", "SAF"),
        ("ucp", "UCP"),
        ("gtsi", "GTSI"),
        ("venda", "Venda"),
        ("compra", "Compra"),
        ("imovel", "Imóvel"),
        ("imoveis", "Imóvel"),
        ("terreno", "Terreno"),
        ("terrenos", "Terreno"),
        ("desdobramento", "Desdobramento"),
        ("presbiterio", "Presbitério"),
        ("jubilacao", "Jubilação")
    ]

    classes = []

    for needle, tag in checks:
        if needle in ementa and tag not in classes:
            classes.append(tag)

    return classes

for item in digesto_json:
    ementa = item['ementa']
    print(ementa)

    resolucao = item['resolucao']
    resolucao = re.sub(r'(?i)\bresolve\b', r'\\n__Resolve__', resolucao)
    
    if len(ementa.split(': ', 1)) > 1:
        ementa_reuniaoInfo, ementa_docInfo = ementa.split(': ', 1)
        ementa_reuniao = ementa_reuniaoInfo.split('-')[0].strip()
        
        # às vezes é CE-E
        ementa_ano = ementa_reuniaoInfo.split(' -')[1].strip()
        
        ano = int(ementa_ano)
        
        classificacao = classificar_ementa(ementa_docInfo)
        
        ementa_docInfo = ementa_docInfo.split('-')
        ementa_docNum = ementa_docInfo[0].strip()
        ementa_docTitle = ementa_docInfo[1].strip()
        doc_info = {
            'reuniao': ementa_reuniao,
            'ano': ano,
            'docNum': ementa_docNum,
            'docTitle': ementa_docTitle,
            'tags': classificacao
        }
        # we wuz writers n shi
        if writing: md_file.write(json.dumps(doc_info, ensure_ascii=False) + '\n')
        if writing: md_file.write(f'{ementa_reuniaoInfo} - {ementa_docNum}: **{ementa_docTitle}**\\n{resolucao}\n')
    
    else:        
        ementa_ano = re.findall(r'\b\d{4}\b', ementa) #finds 4 digit number in ementa
        if not ementa_ano:
            try:
                ementa_ano = '19' + re.findall(r'\b\d{2}\b', ementa)[0] #finds 2 digit number in ementa and prepends 19
            except IndexError:
                # raise ValueError(f"No year found in ementa: {ementa}")  
                continue
            ementa_ano = [ementa_ano]
        if not ementa_ano:
            raise ValueError(f"No year found in ementa: {ementa}")
        if len(ementa_ano) > 1:
            print(f"Multiple years found in ementa: {ementa}")
            print(f"Years found: {repr(ementa_ano)}")
            raise ValueError(f"Multiple years found in ementa: {ementa}")
        ementa_ano = int(ementa_ano[0])
        if ementa_ano == 1660:
            ementa_ano = 1960
        reuniao = ementa.split('-')[0].strip()
        
        doc_info = {
            'reuniao': reuniao,
            'ano': ementa_ano,
            'docNum': None,
            'docTitle': ementa,
            'tags': classificar_ementa(ementa)
        }
        
        # we wuz writers n shi
        if writing: md_file.write(json.dumps(doc_info, ensure_ascii=False) + '\n')
        if writing: md_file.write(f'{reuniao} - {ementa_ano}: **{ementa}**\\n{resolucao}\n')
    docs += 1
    if int(ementa_ano) < 1950:
        docs_before_1950 += 1
print(f'Total docs: {docs}')
# print(f'Docs before 1950: {docs_before_1950}')
if writing: md_file.close()



from digesto_decode import digesto_decode
digesto_decode()