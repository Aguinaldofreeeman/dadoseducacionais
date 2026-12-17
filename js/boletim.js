/* ============================================================
   BOLETIM SEMANAL — ler PDF e exportar DOCX
   Dependências (CDN, carregadas em admin.html):
   - pdf.js 2.11.319  -> window.pdfjsLib
   - docx 8.5.0 (UMD) -> window.docx
   ============================================================ */
(function () {
    'use strict';

    var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.11.338/pdf.worker.min.js';

    var elInput = null, elLer = null, elDocx = null;
    var elPreview = null, elMsg = null, elStatus = null, elResumo = null;
    var blocos = [];
    var nomeBase = 'boletim-semanal';

    /* ---------- utilitários ---------- */

    function $(id) { return document.getElementById(id); }

    function setMsg(texto, tipo) {
        if (!elMsg) return;
        elMsg.textContent = texto || '';
        elMsg.className = 'msg boletim-msg' + (texto ? ' ' + (tipo || '') : '');
        elMsg.style.display = texto ? 'block' : 'none';
    }

    function setStatus(texto) {
        if (!elStatus) return;
        elStatus.textContent = texto || '';
        elStatus.style.display = texto ? 'block' : 'none';
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
        });
    }

    function limpar(s) {
        return String(s == null ? '' : s)
            .replace(/\u00ad/g, '')      /* soft hyphen */
            .replace(/\s+/g, ' ')
            .trim();
    }

    function mediana(nums) {
        if (!nums || !nums.length) return 10;
        var s = nums.slice().sort(function (a, b) { return a - b; });
        var m = Math.floor(s.length / 2);
        return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    }

    function ehNegrito(fontName, nomesFontes) {
        var nome = String((nomesFontes && nomesFontes[fontName]) || fontName || '');
        return /bold|black|heavy|semibold|demi|extrabold|ultrabold/i.test(nome);
    }

    /* ---------- extração e agrupamento ---------- */

    function montarLinhas(items, styles) {
        var uteis = [];
        (items || []).forEach(function (it) {
            if (!it || typeof it.str !== 'string') return;
            if (!it.str.replace(/\s+/g, ' ').trim()) return;
            if (!it.transform || it.transform.length < 6) return;
            uteis.push(it);
        });

        /* PDF: y cresce para cima; ordena por y desc e x asc */
        uteis.sort(function (a, b) {
            var dy = b.transform[5] - a.transform[5];
            if (Math.abs(dy) > 1) return dy;
            return a.transform[4] - b.transform[4];
        });

        var linhas = [];
        var atual = null;
        var yRef = null;
        uteis.forEach(function (it) {
            var y = it.transform[5];
            var size = it.height || Math.abs(it.transform[3]) || 10;
            var tol = Math.max(2, size * 0.35);
            if (atual === null || Math.abs(y - yRef) > tol) {
                if (atual) linhas.push(atual);
                atual = { itens: [it], y: y };
                yRef = y;
            } else {
                atual.itens.push(it);
            }
        });
        if (atual) linhas.push(atual);

        var resultado = [];
        linhas.forEach(function (linha) {
            var itens = linha.itens.slice().sort(function (a, b) {
                return a.transform[4] - b.transform[4];
            });
            var texto = '';
            var maxSize = 0;
            var boldChars = 0;
            var totalChars = 0;
            var prevFim = null;

            itens.forEach(function (it, idx) {
                var x = it.transform[4];
                var w = Number(it.width) || 0;
                var size = it.height || Math.abs(it.transform[3]) || 10;
                var bold = ehNegrito(it.fontName, styles);
                var str = it.str;

                if (idx > 0 && prevFim !== null) {
                    var gap = x - prevFim;
                    if (gap > Math.max(0.6, size * 0.10)) texto += ' ';
                }
                texto += str;
                prevFim = x + w;
                if (size > maxSize) maxSize = size;

                var qtd = str.replace(/\s+/g, '').length;
                totalChars += qtd;
                if (bold) boldChars += qtd;
            });

            var textoLimpo = limpar(texto);
            if (!textoLimpo) return;
            resultado.push({
                texto: textoLimpo,
                /* só é negrito de fato se quase todo o texto estiver em negrito
                   (evita que um link em negrito no meio de um parágrafo o torne heading) */
                bold: totalChars > 0 ? (boldChars / totalChars) >= 0.85 : false,
                size: maxSize || 10,
                y: linha.y
            });
        });
        return resultado;
    }

    function pareceInicioDeItem(texto) {
        return /^\d{1,2}\s*[.\)\-]\s*\S/.test(texto) ||
            /^Interessados?\b/i.test(texto);
    }

    function montarBlocos(linhas, pagina) {
        var blocosPagina = [];
        var atual = null;

        linhas.forEach(function (linha) {
            var novo = !atual;
            if (!novo) {
                var mesmaFonte = atual.bold === linha.bold &&
                    Math.abs(atual.size - linha.size) <= Math.max(0.8, atual.size * 0.08);
                var gapY = atual.yFim - linha.y;
                var limite = Math.max(atual.size, linha.size) * 1.8;
                if (!mesmaFonte || gapY > limite || gapY < -2) novo = true;
            }
            if (pareceInicioDeItem(linha.texto)) novo = true;
            if (novo) {
                if (atual) blocosPagina.push(atual);
                atual = {
                    texto: linha.texto,
                    bold: linha.bold,
                    size: linha.size,
                    yFim: linha.y,
                    pagina: pagina
                };
            } else {
                atual.texto += '\n' + linha.texto;
                atual.yFim = linha.y;
            }
        });
        if (atual) blocosPagina.push(atual);
        return blocosPagina;
    }

    function classificar(blocosLidos) {
        var tamanhos = [];
        blocosLidos.forEach(function (b) {
            if (b.size > 0) tamanhos.push(b.size);
        });
        var med = mediana(tamanhos) || 10;
        var limTitulo = Math.max(14.5, med * 1.45);
        var limSubBold = Math.max(9.5, med * 0.95);
        var limSubGrande = med * 1.7;

        /* Textos repetidos em várias páginas (ex.: cabeçalho de data) não viram heading */
        var paginasPorTexto = {};
        blocosLidos.forEach(function (b) {
            var chave = b.texto.replace(/\s+/g, ' ').trim().toLowerCase();
            if (!paginasPorTexto[chave]) paginasPorTexto[chave] = {};
            paginasPorTexto[chave][b.pagina] = true;
        });

        blocosLidos.forEach(function (b) {
            var chave = b.texto.replace(/\s+/g, ' ').trim().toLowerCase();
            var repeteCabecalho = Object.keys(paginasPorTexto[chave] || {}).length >= 2 &&
                b.size <= med * 1.35;

            if (repeteCabecalho) {
                b.tipo = 'paragrafo';
            } else if (b.bold && b.size >= limTitulo) {
                b.tipo = 'titulo';
            } else if (b.bold && b.size >= limSubBold) {
                b.tipo = 'subtitulo';
            } else if (!b.bold && b.size >= limSubGrande) {
                b.tipo = 'subtitulo';
            } else {
                b.tipo = 'paragrafo';
            }
            /* Preserva a página inicial: títulos/subtítulos da capa centralizados */
            b.centralizado = b.pagina === 1 && b.tipo !== 'paragrafo';
        });
        return blocosLidos;
    }

    function extrairPDF(arrayBuffer, aoProgredir) {
        if (!window.pdfjsLib) {
            return Promise.reject(new Error('pdf.js não carregado. Verifique a conexão com a internet.'));
        }
        pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;

        return pdfjsLib.getDocument({ data: arrayBuffer }).promise.then(function (pdf) {
            var numPaginas = pdf.numPages;
            var todosBlocos = [];
            var pagina = 1;

            function proximaPagina() {
                if (pagina > numPaginas) return Promise.resolve(todosBlocos);
                if (aoProgredir) aoProgredir(pagina, numPaginas);
                var paginaAtual = pagina;
                return pdf.getPage(paginaAtual).then(function (p) {
                    return p.getTextContent().then(function (content) {
                        /* getOperatorList carrega as fontes em p.commonObjs para
                           descobrir o nome real (ex.: "Calibri-Bold"). */
                        return p.getOperatorList().then(function () {
                            var nomesFontes = {};
                            Object.keys(content.styles || {}).forEach(function (id) {
                                try {
                                    var fonte = p.commonObjs.get(id);
                                    if (fonte && fonte.name) nomesFontes[id] = fonte.name;
                                } catch (e) { /* fonte não resolvida */ }
                            });
                            var linhas = montarLinhas(content.items, nomesFontes);
                            todosBlocos = todosBlocos.concat(montarBlocos(linhas, paginaAtual));
                            pagina++;
                            return proximaPagina();
                        });
                    });
                });
            }

            return proximaPagina().then(function (lista) {
                return classificar(lista);
            });
        });
    }

    /* ---------- prévia ---------- */

    function renderPrevia() {
        if (!elPreview) return;
        if (!blocos.length) {
            elPreview.innerHTML = '<p class="boletim-paragrafo">Nenhum conteúdo extraído.</p>';
        } else {
            var html = '';
            blocos.forEach(function (b) {
                var tag = b.tipo === 'titulo' ? 'h2' : (b.tipo === 'subtitulo' ? 'h3' : 'p');
                html += '<' + tag + ' class="boletim-' + b.tipo + '">' + esc(b.texto) + '</' + tag + '>';
            });
            elPreview.innerHTML = html;
        }

        if (elResumo) {
            var nT = 0, nS = 0, nP = 0;
            blocos.forEach(function (b) {
                if (b.tipo === 'titulo') nT++;
                else if (b.tipo === 'subtitulo') nS++;
                else nP++;
            });
            elResumo.innerHTML = '<span>' + nT + ' título(s)</span><span>' + nS + ' subtítulo(s)</span><span>' + nP + ' parágrafo(s)</span>';
            elResumo.style.display = 'flex';
        }
    }

    /* ---------- DOCX ---------- */

    function montarRuns(b) {
        var linhas = b.texto.split('\n');
        var runs = [];
        linhas.forEach(function (linha, i) {
            var opts = { text: linha };
            if (i > 0) opts.break = 1;
            runs.push(new docx.TextRun(opts));
        });
        return runs;
    }

    function gerarDocx() {
        if (!blocos.length) return;
        if (!window.docx) {
            setMsg('Biblioteca docx não carregada. Verifique a conexão com a internet.', 'error');
            return;
        }
        var D = window.docx;

        var children = blocos.map(function (b) {
            var opts = { children: montarRuns(b) };
            if (b.tipo === 'titulo') opts.heading = D.HeadingLevel.HEADING_1;
            else if (b.tipo === 'subtitulo') opts.heading = D.HeadingLevel.HEADING_2;
            if (b.centralizado) opts.alignment = D.AlignmentType.CENTER;
            return new D.Paragraph(opts);
        });

        var doc = new D.Document({
            sections: [{ children: children }]
        });

        setMsg('Gerando DOCX…', 'success');
        elDocx.disabled = true;
        elDocx.textContent = 'Gerando…';

        D.Packer.toBlob(doc).then(function (blob) {
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = nomeBase + '.docx';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
            setMsg('DOCX gerado: ' + nomeBase + '.docx', 'success');
            elDocx.disabled = false;
            elDocx.textContent = '2. Salvar como DOCX';
        }).catch(function (err) {
            console.error('Erro ao gerar DOCX:', err);
            setMsg('Erro ao gerar DOCX: ' + (err && err.message ? err.message : err), 'error');
            elDocx.disabled = false;
            elDocx.textContent = '2. Salvar como DOCX';
        });
    }

    /* ---------- leitura do arquivo ---------- */

    function ler() {
        var file = elInput && elInput.files && elInput.files[0];
        if (!file) {
            setMsg('Selecione um arquivo PDF primeiro.', 'error');
            return;
        }
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
            setMsg('Selecione um arquivo .pdf válido.', 'error');
            return;
        }

        nomeBase = file.name.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'boletim-semanal';

        setMsg('');
        setStatus('Lendo PDF…');
        elLer.disabled = true;
        elLer.textContent = 'Lendo…';
        elDocx.disabled = true;
        if (elPreview) elPreview.innerHTML = '';
        if (elResumo) elResumo.style.display = 'none';
        blocos = [];

        var reader = new FileReader();
        reader.onload = function (e) {
            extrairPDF(e.target.result, function (pagina, total) {
                setStatus('Lendo página ' + pagina + ' de ' + total + '…');
            }).then(function (lista) {
                blocos = lista;
                renderPrevia();
                setStatus('');
                setMsg('PDF lido: ' + blocos.length + ' blocos extraídos.', 'success');
                elLer.disabled = false;
                elLer.textContent = '1. Ler e Pré-visualizar';
                elDocx.disabled = blocos.length === 0;
            }).catch(function (err) {
                console.error('Erro ao ler PDF:', err);
                setStatus('');
                setMsg('Erro ao ler PDF: ' + (err && err.message ? err.message : err), 'error');
                elLer.disabled = false;
                elLer.textContent = '1. Ler e Pré-visualizar';
            });
        };
        reader.onerror = function () {
            setStatus('');
            setMsg('Erro ao ler o arquivo.', 'error');
            elLer.disabled = false;
            elLer.textContent = '1. Ler e Pré-visualizar';
        };
        reader.readAsArrayBuffer(file);
    }

    /* ---------- inicialização ---------- */

    function init() {
        elInput = $('boletim-file');
        elLer = $('boletim-ler');
        elDocx = $('boletim-docx');
        elPreview = $('boletim-preview');
        elMsg = $('boletim-msg');
        elStatus = $('boletim-status');
        elResumo = $('boletim-resumo');
        if (!elInput || !elLer || !elDocx) return;

        elLer.addEventListener('click', ler);
        elDocx.addEventListener('click', gerarDocx);
        elInput.addEventListener('change', function () {
            blocos = [];
            if (elPreview) elPreview.innerHTML = '';
            if (elResumo) elResumo.style.display = 'none';
            setMsg('');
            setStatus('');
            elDocx.disabled = true;
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
