# SDD ledger — plan: docs/superpowers/plans/2026-12-15-filtro-mes-a-mes-presenca.md

Pre-flight: Task 1 produz `#filtro-modo`; Task 2 consome (`selM`,`MODO`) — consistente.
Task 3 produz `LT` com campo `per`; Task 4 consome `LT.per` para renderizar — consistente.
Task 6 consome `LT` e `MODO` — consistente.
Ruling (Task 3): plano escrevia `filt(BY[p],0,1)` (ignoraria o filtro PEI); o correto é
respeitar TODOS os filtros na tabela mês a mês, como a tabela única faz → usar `filt(BY[p])`.
Ruling (Task 3): dp/da no modo mês a mês comparam com o período anterior na sequência PER;
escola ausente no período anterior → `null` ('–'), mesma regra do modo único.
Ruling (Task 3): ao entrar no modo mês a mês, ordenação padrão = período desc
(`ts={k:'per',d:-1}`); 'per' entra em TX (ordenação textual, ISO ordena cronológico).
Ruling (Task 5): teste de proteção nasce verde (valida preservação de comportamento, não
novo comportamento); sem RED natural, contrato = permanecer verde após Tasks 3–4.
Ruling (Task 6): extrair `csvText()` pura (o onclick passa a usá-la) para o teste poder
chamá-la diretamente — melhoria de testabilidade exigida pelo TDD.
Testes: `tests/presenca-mes-a-mes.test.js` (arrow function executada via Firefox MCP
evaluate_script contra a página local + mock em config.js, que NÃO é commitado).

Harness: mock com 3 meses (2026-09/10/11) e 3 escolas — ESCOLA C ausente em 2026-10
(caso-limite: escola sem dado no mês anterior → evolução '–').
Esperados do mock: modo mesames → LT.length = 8; A em out dp=+4 (92−88);
A em nov dp=−6 (86−92); C em nov dp=null (ausente em out); período único nov → 3 escolas.

Task 1: complete (commit b54c393; testes: evaluate_script T1 → 5/5 GREEN após RED)
Task 2: complete (commit 0636318; testes: T2 → 4/4 GREEN após RED)
Task 3: complete (commit 7a54ffd; testes: T3 → 12/12 GREEN após RED)
Task 4: complete (commit a73674d; testes: T4 → 6/6 GREEN após RED)
  Task 4 Ruling: teste T4 esperava th 'Período' exato, mas o th ativo exibe o marcador
  de ordenação ('Período ▼') — comportamento padrão da tabela; corrigido o teste, não o código.
Task 5: complete (commit c33384c; testes: T5 → 10/10, nasceu verde como previsto no
  pre-flight — proteção de não-regressão; nenhuma mudança de código necessária)
Task 6: complete (commit 7daeb13; testes: T6 → 4/4 GREEN após RED)
  Task 6 ajuste de teste: expectativa usava codigo '100'; o mock usa '111' — corrigido o teste.
Task 7: complete — suíte completa T1..T6: 41/41 GREEN; QA visual programático:
  claro contraste tabela 14,63:1; dark 13,81:1; mobile 390px sem overflow horizontal;
  #filtro-modo herda o estilo dos demais selects nos dois temas.
  Screenshots: C:\Users\Aguinaldo\.firefox-mcp\output\presenca-mesames-{claro,dark,mobile}.png
  Incidente do harness: script de teste removeu o <style> principal da página ao casar
  '--bg:#0b1220' (que também existe no @media dark do arquivo); página em disco intacta,
  aba recarregada e verificação refeita com style marcado (data-harness). Sem impacto no produto.

