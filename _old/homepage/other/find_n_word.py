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
representante imediato do povo
'''

comment = \
'''
A analogia deste artigo com o artigo 30/CI é muita estreita. A diferença é que aqui se especifica e detalha o ministério do presbítero na Igreja.  Representante imediato do povo? “Povo”, neste contexto, deve ser entendido como “Igreja”. “Povo” é termo inespecífico, especialmente quando se acrescenta o adjunto adnominal, “de Deus”. Mentalmente se lhe generaliza a ideia, especialmente à primeira vista. Administrativamente falando, pode-se dizer que o presbítero é “representante imediato” dos membros da Igreja junto ao Conselho, mas tal designação e semelhante entendimento, se não receberem conotações teológicas cabíveis, podem “politizar” o cargo de presbítero e o próprio ofício do presbiterato. Visitando um colega de ministério, e durante as conversas sobre a Igreja de que era pastor, ele me disse: “A Igreja está muito bem representada no Conselho, que se compõe de um negro, um operário, dois proprietários rurais e um trabalhador liberal.” Perguntei ao ministro se “cada representação” tinha reivindicações distintas ou específicas no Conselho, representando bem a sua classe”. Ele, pensando um pouco, me disse que inda não tinha observado. Ainda bem! Temos de reter o conceito de que a Igreja, embora heterogênea em sua 65  composição social, é um corpo uno. Os membros recolhidos de todos os seguimentos sociais e todas as faixas etárias unificam-se em Cristo Jesus e nele se igualam: todos são filhos de Deus e irmãos uns dos outros, sem qualquer distinção. O presbítero, portanto, é representante do “corpo eclesial”, onde todos são iguais. Aqui cabe a citação de Gl 3.27,28: Porque todos quantos fostes batizados em Cristo de Cristo vos revestistes. Dessarte, não pode haver judeu nem grego; nem escravo nem liberto; nem homem nem mulher; porque todos vós sois um em Cristo Jesus.  Rigorosa e teologicamente falando, o presbítero é “ministro regente”, membro do colegiado de “pastores do rebanho”, o Conselho. Cremos, como bons reformados, que a Igreja, como instrumento da vontade divina, elege os que Deus vocaciona e escolhe. Portanto, em última análise, o presbítero co-pastoreia o rebanho, integrado no conjunto de seus pares: outros presbíteros regentes e o docente. Ele é pastor, não representante de indivíduos ou classes. Os indivíduos e as classes desaparecem no organismo eclesial. Divide a Igreja em seguimentos discriminatórios aquele que pensa que um negro no conselho representa os negros da Igreja. Para o Senhor da Igreja não há preto, branco, amarelo cafuzo: todos são irmãos, filhos de Deus, unidos em Cristo e lateralmente confraternizados. O Supremo Concílio criou, em 1970, cursos de extensão teológica para presbíteros e diáconos em três níveis: primário, secundário e superior ( cf SC- 70005 ), mas, na prática, tais cursos não funcionaram, pelo menos em âmbito nacional ou por carência de recursos monetários e humanos ou desinteresses dos próprios oficiais. A eleição de oficiais ( pastores, presbíteros e diáconos ) realiza-se em assembleias extraordinárias, convocadas para tais fins, mas com a presença de membros comungantes menores de 18 anos, que podem votar, mas não podem ser votados ( cf Art. 13 e §§ ). A votação deve ser, obrigatoriamente, por escrutínio secreto ( cf SC-54-108, analogia com Art. 28.c do RI/Presbitério ), com quorum estabelecido ou por anotação dos nomes dos membros presentes em folhas de chamada ou por tomada de assinaturas individuais. Embora um homem de 18 anos, solteiro, possa ser votado para presbítero, não é prudente a colocação no presbiterato de pessoa tão jovem e, consequentemente, sem experiência comprovada de vocação ministerial. Aconselhamos a idade mínima de 21 anos para o ministério presbiteral, mesmo dos casados menores de 18 anos.
'''

linenum = 170
page = 64

result = find_word_indices(section, linenum)
print_found(result, comment, linenum, page)