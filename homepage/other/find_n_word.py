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
            "category": "Onésio",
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
Estes ofícios são perpétuos 
'''

comment = \
'''
Perenidade de ofício. A ordenação é de caráter permanente, estabelecendo a perpetuidade do ofício. O exercício da função, no entanto, cessa com o término do mandato, mas ele fica em disponibilidade. No caso de exoneração por disciplina, 36  além da perda do mandato, fica sem efeito a sua ordenação e o seu direito de disponibilidade ( cf Art. 54, § 2o ).
'''

linenum = 102
page = 35

result = find_word_indices(section, linenum)
print_found(result, comment, linenum, page)