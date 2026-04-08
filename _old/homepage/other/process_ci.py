from old.homepage.other.process_ci_suite import *

ci_path = 'homepage/other/ci_ipb_info.md'
constituicao = process_code(ci_path)
for obj in constituicao:
    obj.spell()