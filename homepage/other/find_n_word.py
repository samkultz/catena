# -*- coding: utf-8 -*-
import re, json, pyperclip, unidecode
def remove_non_words(input_string):
    # Replace punctuation with spaces instead of removing it completely
    input_string = input_string.strip()
    send =  unidecode.unidecode(input_string)
    send = re.sub(r'[^a-zA-Z0-9\s]', '', send)
    return send


def find_word_indices(section: str, line_num):
    text = open('homepage/other/ci_ipb_info.md', 'r').readlines()[int(line_num) - 1]
    text = remove_non_words(text).lower()
    section = remove_non_words(section).lower()

    words = text.split()
    section_words = section.split(' ')
    print(section_words)
    section_length = len(section_words)

    for i in range(len(words) - section_length+1):
        if words[i:i + section_length] == section_words:
            return i+1, i + section_length

    print(text)
    return None

def print_found(result, comment = '', line_num = None, page = ''):
    if page != '': comment += f'(p. {page})'
    if result is not None:
        if line_num is None: line_num = input('line_number = ')
        start, end = result
        
        output = {
            "line_start": int(line_num),
            "word_start": start,
            "line_end": int(line_num),
            "word_end": end,
            "category": "Onézio",
            "content": comment,
        }
        result = ',\n' + json.dumps(output, indent=4, ensure_ascii=False)
        pyperclip.copy(result)  # Copy to clipboard
        print('\nCopied to clipboard\n')
        # print(result)  
    else:
        print("\nSection not found in the text.\n")

section = \
'''
presbítero 
'''

comment = \
'''
Do presbítero. O vínculo ministerial do presbítero é com a Igreja local, onde ele exerce a função de “ministro regente”, isto é, aquele que tem, por ofício, o dever de participar, com os demais membros do Conselho, da administração geral da instituição religiosa a que pertence, bem como ser exemplo de dignidade, honra, fidelidade, santidade e consagração. Um das sacratíssimas funções do presbítero é o de aconselhamento dos neófitos e dos aflitos. Para tanto, deve ter zelo ministerial e dom para ser conselheiro eficiente. Sendo membro da Igreja e componente natural do conselho, o presbítero, quando encerrar o seu mandato, fica em disponibilidade na sua Igreja, e somente nela; não em outra. No entanto, ele portará o título de presbítero em qualquer igreja em que esteja presente temporariamente ou freqüente regularmente. Como disponível em sua Igreja, não em outra, ele pode ser solicitado, quando houver necessidade, para auxiliar na ministração da Santa Ceia.
'''

linenum = 105
page = 37

result = find_word_indices(section, linenum)
print_found(result, comment, linenum, page)