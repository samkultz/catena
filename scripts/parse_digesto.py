from unidecode import unidecode
import re, json

digesto_txt_path = '/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto_response.txt'
digesto_txt = open(digesto_txt_path, 'r').read()
digesto_json = json.loads(digesto_txt)

md_path = open('/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto.md', 'w')

def classificar_ementa(ementa):
    ementa = unidecode(ementa)
    classes = []
    if 'relatorio' in ementa.lower():
        classes.append('Relatório')
    if 'indicacoes' in ementa.lower():
        classes.append('Indicações')
    if 'indicacao' in ementa.lower():
        classes.append('Indicações')
    if 'mackenzie' in ementa.lower():
        classes.append('Mackenzie')
    if 'verba' in ementa.lower():
        classes.append('Verba')
    if 'executiva' in ementa.lower():
        classes.append('Executiva')
    if 'orcamento' in ementa.lower():
        classes.append('Orçamento')
    if 'orcamentaria' in ementa.lower():
        classes.append('Orçamento')
    if 'orcamentario' in ementa.lower():
        classes.append('Orçamento')
    if 'estatuto' in ementa.lower():
        classes.append('Estatuto')
    if 'ump' in ementa.lower():
        classes.append('UMP')
    if 'upa' in ementa.lower():
        classes.append('UPA')
    if 'saf' in ementa.lower():
        classes.append('SAF')
    if 'ucp' in ementa.lower():
        classes.append('UCP')
    if 'verba' in ementa.lower():
        classes.append('Verba')
    if 'venda' in ementa.lower():
        classes.append('Venda')
    if 'compra' in ementa.lower():
        classes.append('Compra')
    if 'imovel' in ementa.lower():
        classes.append('Imóvel')
    if 'imoveis' in ementa.lower():
        classes.append('Imóvel')
    if 'terreno' in ementa.lower():
        classes.append('Terreno')
    if 'terrenos' in ementa.lower():
        classes.append('Terreno')
    if 'desdobramento' in ementa.lower():
        classes.append('Desdobramento')
    if 'presbiterio' in ementa.lower():
        classes.append('Presbitério')
    
    return classes

for item in digesto_json:
    writing = True
    ementa = item['ementa']

    resolucao = item['resolucao']
    resolucao = re.sub(r'Resolve', r'\\nResolve', resolucao)
    resolucao = re.sub(r'RESOLVE', r'\\nResolve', resolucao)
    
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
        if writing: md_path.write(json.dumps(doc_info, ensure_ascii=False) + '\n')
        if writing: md_path.write(f'{ementa_reuniaoInfo} - {ementa_docNum}: **{ementa_docTitle}**\\n{resolucao}\n')
    # outro formato, uma linha
    else:
        if writing: md_path.write(f'**{ementa}**\\n{resolucao}\n')