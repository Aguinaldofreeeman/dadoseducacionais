/* ============================================================
   BOLETIM SEMANAL — ler PDF e exportar DOCX
   Dependências (CDN, carregadas em admin.html):
   - pdf.js 2.11.338  -> window.pdfjsLib
   - docx 8.5.0 (UMD) -> window.docx

   O DOCX gerado sempre começa pela capa padrão da Unidade Regional
   de Ensino de Marília (assets/boletim/capa-uremar.png). Em seguida
   vem o conteúdo do PDF enviado: a imagem da página 1 (capa) e todo
   o texto estruturado em títulos, subtítulos e parágrafos.
   ============================================================ */
(function () {
    'use strict';

    var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.11.338/pdf.worker.min.js';
    var CAPA_PADRAO_URL = 'assets/boletim/capa-uremar.png';

    /* Rodapé fixo da capa (conforme modelo). Ajuste aqui se o nome/cargo mudar. */
    var CAPA_RODAPE = [
        { texto: 'M\u00e1rcia Cavalcante Marcusso', italic: true, color: '#FFFFFF', size: 29, y: 1470 },
        { texto: '- Coordenadora Dirigente Regional de Ensino de Mar\u00edlia -', italic: false, color: '#FFFFFF', size: 27, y: 1508 },
        { texto: 'demar@educacao.sp.gov.br', italic: true, color: '#0563C1', size: 25, y: 1564 }
    ];

    /* Imagens menores que isso (ícones/bullets) são ignoradas */
    var IMG_MIN_AREA = 10000;
    /* Largura máxima da imagem no DOCX (px a 96 dpi; A4 útil ≈ 602 px) */
    var IMG_MAX_WIDTH = 600;
    var IMG_MAX_HEIGHT = 700;

    var elInput = null, elLer = null, elDocx = null;
    var elAno = null, elNumero = null, elData = null;
    var elPreview = null, elMsg = null, elStatus = null, elResumo = null;
    var blocos = [];
    var nomeBase = 'boletim-semanal';
    var capaBytes = null;
    var capaBaseImg = null;
    var previewUrls = [];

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

    function semAcento(s) {
        return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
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

    function limparPreviewUrls() {
        previewUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { } });
        previewUrls = [];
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

    /* Une duas linhas do mesmo bloco em texto corrido. Se a linha anterior
       termina em hífen e a próxima começa com minúscula, é hifenização:
       junta sem hífen e sem espaço ("atendimen-" + "to" -> "atendimento"). */
    function juntarLinhas(anterior, proxima) {
        var a = String(anterior || '');
        var b = String(proxima || '').replace(/^\s+/, '');
        if (/[-–—]$/.test(a) && /^[a-zà-ÿ]/.test(b)) {
            return a.slice(0, -1) + b;
        }
        return a + ' ' + b;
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
                atual.texto = juntarLinhas(atual.texto, linha.texto);
                atual.yFim = linha.y;
            }
        });
        if (atual) blocosPagina.push(atual);
        return blocosPagina;
    }

    function classificar(blocosTexto) {
        var tamanhos = [];
        blocosTexto.forEach(function (b) {
            if (b.size > 0) tamanhos.push(b.size);
        });
        var med = mediana(tamanhos) || 10;
        var limTitulo = Math.max(14.5, med * 1.45);
        var limSubBold = Math.max(9.5, med * 0.95);
        var limSubGrande = med * 1.7;

        /* Textos repetidos em várias páginas (ex.: cabeçalho de data) não viram heading */
        var paginasPorTexto = {};
        blocosTexto.forEach(function (b) {
            var chave = b.texto.replace(/\s+/g, ' ').trim().toLowerCase();
            if (!paginasPorTexto[chave]) paginasPorTexto[chave] = {};
            paginasPorTexto[chave][b.pagina] = true;
        });

        blocosTexto.forEach(function (b) {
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
        return blocosTexto;
    }

    /* ---------- formatação de órgão e título do comunicado ---------- */

    /* Devolve apenas a sigla quando o heading identifica um órgão:
       "ESCOLA ... (EFAPE)" -> EFAPE; "SUART - SUBSECRETARIA ..." -> SUART;
       "ESE/EEC/ASURE/SEPES" -> ESE/EEC/ASURE/SEPES. Linhas de sumário
       (com "....") e títulos da capa não entram aqui. */
    function siglaOrgao(texto, ehTitulo) {
        var t = limpar(texto);
        if (!t || /\.{3,}/.test(t)) return null;

        var m = t.match(/^([A-Z][A-Z0-9\/]{1,24})\s*[-–—]\s*(.+)$/);
        if (m) {
            var resto = m[2].replace(/\s+/g, ' ').trim();
            var letras = resto.replace(/[^A-Za-zÀ-ÿ]/g, '');
            if (letras.length >= 6 && resto === resto.toUpperCase() &&
                /SUBSECRETARIA|SECRETARIA/.test(semAcento(resto))) return m[1];
        }

        if (ehTitulo) {
            m = t.match(/^(.+?)\s*\(([A-Z][A-Z0-9\/]{1,24})\)$/);
            if (m) {
                var antes = m[1].replace(/\s+/g, ' ').trim();
                if (antes.length >= 15 && antes === antes.toUpperCase()) return m[2];
            }
        }

        if (/^[A-Z][A-Z0-9]{1,}(?:\/[A-Z][A-Z0-9]*)+$/.test(t)) return t;
        return null;
    }

    function formatarBlocos(lista) {
        var orgaoAnterior = false;
        lista.forEach(function (b) {
            b.orgao = null;
            b.tituloComunicado = false;
            b.textoExibicao = b.texto;
            if (b.tipo === 'imagem') {
                orgaoAnterior = false;
                return;
            }
            var ehHeading = b.tipo === 'titulo' || b.tipo === 'subtitulo';
            if (ehHeading && b.pagina !== 1) {
                var sigla = siglaOrgao(b.texto, b.tipo === 'titulo');
                if (sigla) {
                    b.orgao = sigla;
                    b.textoExibicao = sigla;
                    orgaoAnterior = true;
                    return;
                }
                if (orgaoAnterior && !pareceInicioDeItem(b.texto) &&
                    !/Interessados?\s*:/i.test(b.texto)) {
                    b.tituloComunicado = true;
                    orgaoAnterior = false;
                    return;
                }
            }
            orgaoAnterior = false;
        });
    }

    function dataPorExtenso(iso) {
        var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return '';
        var meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
        var dia = parseInt(m[3], 10);
        var mes = meses[parseInt(m[2], 10) - 1];
        var ano = m[1];
        if (!mes || !dia) return '';
        return 'Marília, ' + dia + ' de ' + mes + ' de ' + ano + '.';
    }

    function anoDaData(iso) {
        var m = String(iso || '').match(/^(\d{4})-/);
        return m ? m[1] : String(new Date().getFullYear());
    }

    function hojeIso() {
        var d = new Date();
        var mm = String(d.getMonth() + 1).padStart(2, '0');
        var dd = String(d.getDate()).padStart(2, '0');
        return d.getFullYear() + '-' + mm + '-' + dd;
    }

    function marcarQuebraSumario(lista) {
        var iSum = -1;
        for (var i = 0; i < lista.length; i++) {
            if (lista[i].tipo !== 'imagem' && /^SUM[ÁA]RIO/i.test(lista[i].texto || '')) { iSum = i; break; }
        }
        if (iSum < 0) return;
        var paginaSumario = lista[iSum].pagina;
        /* o sumário termina quando começa a próxima página do PDF */
        for (var j = iSum + 1; j < lista.length; j++) {
            if (lista[j].tipo === 'imagem') continue;
            if (lista[j].pagina > paginaSumario) {
                lista[j].quebraAntes = true;
                return;
            }
        }
    }

    /* ---------- imagens do PDF ---------- */

    function imagemParaBloco(obj) {
        var w = obj.width, h = obj.height, kind = obj.kind, data = obj.data;
        if (!w || !h || !data) return Promise.resolve(null);
        if (w * h < IMG_MIN_AREA) return Promise.resolve(null);

        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        var imageData = ctx.createImageData(w, h);
        var out = imageData.data;

        if (kind === 2) {
            /* RGB 24bpp -> RGBA */
            for (var i = 0, j = 0, k = 0; i < w * h; i++) {
                out[j++] = data[k++];
                out[j++] = data[k++];
                out[j++] = data[k++];
                out[j++] = 255;
            }
        } else if (kind === 3) {
            /* RGBA 32bpp -> compõe sobre fundo branco (DOCX é página branca) */
            for (var p = 0, q = 0; p < w * h; p++, q += 4) {
                var a = data[q + 3] / 255;
                out[q] = Math.round(data[q] * a + 255 * (1 - a));
                out[q + 1] = Math.round(data[q + 1] * a + 255 * (1 - a));
                out[q + 2] = Math.round(data[q + 2] * a + 255 * (1 - a));
                out[q + 3] = 255;
            }
        } else {
            /* GRAYSCALE_1BPP ou outros formatos: ignora */
            return Promise.resolve(null);
        }

        ctx.putImageData(imageData, 0, 0);

        return new Promise(function (resolve) {
            canvas.toBlob(function (blob) {
                if (!blob) return resolve(null);
                var reader = new FileReader();
                reader.onload = function () {
                    resolve({ bytes: new Uint8Array(reader.result), w: w, h: h });
                };
                reader.onerror = function () { resolve(null); };
                reader.readAsArrayBuffer(blob);
            }, 'image/png');
        });
    }

    function extrairImagensPagina(p, operatorList) {
        if (!operatorList || !pdfjsLib.OPS) return Promise.resolve([]);
        var OPS = pdfjsLib.OPS;
        var nomesOps = {};
        for (var k in OPS) {
            if (Object.prototype.hasOwnProperty.call(OPS, k)) nomesOps[OPS[k]] = k;
        }
        var vistos = {};
        var promessas = [];

        for (var i = 0; i < operatorList.fnArray.length; i++) {
            var fn = operatorList.fnArray[i];
            if (nomesOps[fn] !== 'paintImageXObject') continue;
            var args = operatorList.argsArray[i];
            var id = args && args[0];
            if (!id || vistos[id]) continue;
            vistos[id] = true;

            var obj = null;
            try { obj = p.objs.get(id); } catch (e1) {
                try { obj = p.commonObjs.get(id); } catch (e2) { obj = null; }
            }
            if (!obj || !obj.width || !obj.height || !obj.data) continue;
            if (obj.width * obj.height < IMG_MIN_AREA) continue;
            promessas.push(imagemParaBloco(obj));
        }

        return Promise.all(promessas).then(function (lista) {
            return lista.filter(function (x) { return !!x; });
        });
    }

    function extrairPDF(arrayBuffer, aoProgredir) {
        if (!window.pdfjsLib) {
            return Promise.reject(new Error('pdf.js não carregado. Verifique a conexão com a internet.'));
        }
        pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;

        return pdfjsLib.getDocument({ data: arrayBuffer }).promise.then(function (pdf) {
            var numPaginas = pdf.numPages;
            var paginasConteudo = [];
            var pagina = 1;
            var capaUremar = false;

            function proximaPagina() {
                if (pagina > numPaginas) return Promise.resolve(paginasConteudo);
                if (aoProgredir) aoProgredir(pagina, numPaginas);
                var paginaAtual = pagina;
                return pdf.getPage(paginaAtual).then(function (p) {
                    return p.getTextContent().then(function (content) {
                        /* getOperatorList carrega as fontes em p.commonObjs e as
                           imagens em p.objs, permitindo descobrir o nome real da
                           fonte (ex.: "Calibri-Bold") e extrair as imagens. */
                        return p.getOperatorList().then(function (opList) {
                            var nomesFontes = {};
                            Object.keys(content.styles || {}).forEach(function (id) {
                                try {
                                    var fonte = p.commonObjs.get(id);
                                    if (fonte && fonte.name) nomesFontes[id] = fonte.name;
                                } catch (e) { /* fonte não resolvida */ }
                            });
                            var linhas = montarLinhas(content.items, nomesFontes);
                            var blocosPagina = montarBlocos(linhas, paginaAtual);

                            if (paginaAtual === 1) {
                                var textoPagina = semAcento(blocosPagina.map(function (b) { return b.texto; }).join(' '));
                                capaUremar = /UNIDADE REGIONAL DE ENSINO DE MARILIA/.test(textoPagina) &&
                                    /BOLETIM SEMANAL/.test(textoPagina);
                            }

                            var processarImagens = function () {
                                if (capaUremar && paginaAtual === 1) {
                                    /* a capa padrão substitui a página inicial do UREMAR */
                                    paginasConteudo.push({ pagina: paginaAtual, blocos: [], imagens: [] });
                                    return Promise.resolve();
                                }
                                /* não embute imagens do PDF no DOCX (a capa padrão já é a primeira página) */
                                paginasConteudo.push({ pagina: paginaAtual, blocos: blocosPagina, imagens: [] });
                                return Promise.resolve();
                            };

                            return processarImagens().then(function () {
                                pagina++;
                                return proximaPagina();
                            });
                        });
                    });
                });
            }

            return proximaPagina().then(function (paginas) {
                var todosTexto = [];
                paginas.forEach(function (pg) {
                    pg.blocos.forEach(function (b) { todosTexto.push(b); });
                });
                classificar(todosTexto);
                formatarBlocos(todosTexto);
                marcarQuebraSumario(todosTexto);

                var lista = [];
                paginas.forEach(function (pg) {
                    pg.imagens.forEach(function (im) {
                        var url = URL.createObjectURL(new Blob([im.bytes], { type: 'image/png' }));
                        previewUrls.push(url);
                        lista.push({
                            tipo: 'imagem',
                            pagina: pg.pagina,
                            bytes: im.bytes,
                            width: im.w,
                            height: im.h,
                            url: url
                        });
                    });
                    pg.blocos.forEach(function (b) { lista.push(b); });
                });
                return lista;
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
                if (b.tipo === 'imagem') {
                    html += '<figure class="boletim-imagem"><img src="' + b.url + '" alt="Imagem extraída do PDF"></figure>';
                    return;
                }
                var tag = b.tipo === 'titulo' ? 'h2' : (b.tipo === 'subtitulo' ? 'h3' : 'p');
                var classe = 'boletim-' + b.tipo;
                if (b.orgao) classe += ' boletim-orgao';
                else if (b.tituloComunicado) classe += ' boletim-titulo-comunicado';
                html += '<' + tag + ' class="' + classe + '">' + esc(b.textoExibicao || b.texto) + '</' + tag + '>';
            });
            elPreview.innerHTML = html;
        }

        if (elResumo) {
            var nT = 0, nS = 0, nP = 0, nI = 0;
            blocos.forEach(function (b) {
                if (b.tipo === 'titulo') nT++;
                else if (b.tipo === 'subtitulo') nS++;
                else if (b.tipo === 'imagem') nI++;
                else nP++;
            });
            var resumo = '<span>' + nT + ' título(s)</span><span>' + nS + ' subtítulo(s)</span><span>' + nP + ' parágrafo(s)</span>';
            if (nI) resumo += '<span>' + nI + ' imagem(ns)</span>';
            elResumo.innerHTML = resumo;
            elResumo.style.display = 'flex';
        }
    }

    /* ---------- DOCX ---------- */

    function montarRuns(b) {
        var linhas = b.textoExibicao ? b.textoExibicao.split('\n') : b.texto.split('\n');
        var ehHeading = b.tipo === 'titulo' || b.tipo === 'subtitulo';
        var base = { font: 'Calibri', size: ehHeading ? 24 : 22 }; /* 24 = 12 pt; 22 = 11 pt */
        if (b.orgao) {
            base.color = 'FFFFFF';
            base.bold = true;
        } else if (b.tituloComunicado) {
            base.color = '000000';
            base.bold = true;
        }
        var runs = [];
        linhas.forEach(function (linha, i) {
            var opts = { text: linha, font: base.font, size: base.size };
            if (base.color) opts.color = base.color;
            if (base.bold) opts.bold = true;
            if (i > 0) opts.break = 1;
            runs.push(new docx.TextRun(opts));
        });
        return runs;
    }

    function dimsImagem(b) {
        var w = b.width, h = b.height;
        if (w > IMG_MAX_WIDTH) {
            h = Math.round(h * IMG_MAX_WIDTH / w);
            w = IMG_MAX_WIDTH;
        }
        if (h > IMG_MAX_HEIGHT) {
            w = Math.round(w * IMG_MAX_HEIGHT / h);
            h = IMG_MAX_HEIGHT;
        }
        return { width: Math.max(1, w), height: Math.max(1, h) };
    }

    function montarChildren(D) {
        return blocos.map(function (b) {
            if (b.tipo === 'imagem') {
                var dim = dimsImagem(b);
                return new D.Paragraph({
                    alignment: D.AlignmentType.CENTER,
                    spacing: { before: 120, after: 120 },
                    children: [new D.ImageRun({
                        data: b.bytes,
                        transformation: { width: dim.width, height: dim.height }
                    })]
                });
            }
            var opts = { children: montarRuns(b) };
            if (b.quebraAntes) opts.pageBreakBefore = true;
            if (b.centralizado) opts.alignment = D.AlignmentType.CENTER;
            if (b.orgao) {
                opts.shading = { type: 'clear', color: 'auto', fill: '000000' };
                opts.alignment = D.AlignmentType.RIGHT;
                opts.spacing = { before: 160, after: 40 };
            } else if (b.tituloComunicado) {
                opts.shading = { type: 'clear', color: 'auto', fill: '92D050' };
                opts.alignment = D.AlignmentType.LEFT;
                opts.spacing = { before: 40, after: 80 };
            }
            return new D.Paragraph(opts);
        });
    }

    function carregarCapaBase() {
        if (capaBaseImg) return Promise.resolve(capaBaseImg);
        return new Promise(function (resolve, reject) {
            var img = new Image();
            img.onload = function () { capaBaseImg = img; resolve(img); };
            img.onerror = function () { reject(new Error('Não foi possível carregar a capa padrão (' + CAPA_PADRAO_URL + ').')); };
            img.src = CAPA_PADRAO_URL;
        });
    }

    function desenharCapa(ano, numero, dataIso) {
        return carregarCapaBase().then(function (img) {
            var canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            var ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);

            var verde = '#92D050';
            // limpa áreas de texto dinâmico (por segurança)
            ctx.fillStyle = verde;
            ctx.fillRect(170, 720, 500, 90);
            ctx.fillRect(780, 800, 430, 60);
            ctx.fillRect(60, 1440, 1135, 155);

            // Ano / número
            var anoTxt = String(ano || '').trim();
            var numTxt = String(numero || '').trim();
            var anoNum = anoDaData(dataIso);
            var linhaAno = 'Ano ' + anoTxt + ' – nº' + numTxt + '/' + anoNum;
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '50px Calibri, Arial, sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(linhaAno, 189, 785);

            // Data
            var dataTxt = dataPorExtenso(dataIso);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '25px Calibri, Arial, sans-serif';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(dataTxt, 1194, 838);

            // Rodapé fixo
            CAPA_RODAPE.forEach(function (r) {
                ctx.fillStyle = r.color;
                ctx.font = (r.italic ? 'italic ' : '') + r.size + 'px Calibri, Arial, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'alphabetic';
                ctx.fillText(r.texto, canvas.width / 2, r.y);
            });

            return new Promise(function (resolve, reject) {
                canvas.toBlob(function (blob) {
                    if (!blob) return reject(new Error('Falha ao gerar a capa.'));
                    var reader = new FileReader();
                    reader.onload = function () { resolve(new Uint8Array(reader.result)); };
                    reader.onerror = function () { reject(new Error('Falha ao ler a capa gerada.')); };
                    reader.readAsArrayBuffer(blob);
                }, 'image/png');
            });
        });
    }

    function gerarDocx() {
        if (!blocos.length) return;
        if (!window.docx) {
            setMsg('Biblioteca docx não carregada. Verifique a conexão com a internet.', 'error');
            return;
        }
        var D = window.docx;
        var ano = elAno ? String(elAno.value || '').trim() : '';
        var numero = elNumero ? String(elNumero.value || '').trim() : '';
        var dataIso = elData ? String(elData.value || '').trim() : '';

        if (!ano) { setMsg('Informe o ano da capa (ex.: VI).', 'error'); if (elAno) elAno.focus(); return; }
        if (!numero) { setMsg('Informe o número do boletim URE.', 'error'); if (elNumero) elNumero.focus(); return; }
        if (!dataIso) { setMsg('Informe a data da capa.', 'error'); if (elData) elData.focus(); return; }

        setMsg('Gerando DOCX…', 'success');
        elDocx.disabled = true;
        elDocx.textContent = 'Gerando…';

        desenharCapa(ano, numero, dataIso).then(function (capa) {
            var children = montarChildren(D);
            var pageA4 = { width: 11906, height: 16838 }; /* twips */
            var capaParagrafo = new D.Paragraph({
                alignment: D.AlignmentType.CENTER,
                spacing: { before: 0, after: 0, line: 240 },
                children: [new D.ImageRun({
                    data: capa,
                    transformation: { width: 793, height: 1121 }
                })]
            });

            var doc = new D.Document({
                sections: [
                    {
                        properties: {
                            page: {
                                size: pageA4,
                                margin: { top: 0, right: 0, bottom: 0, left: 0, header: 0, footer: 0, gutter: 0 }
                            }
                        },
                        children: [capaParagrafo]
                    },
                    {
                        properties: {
                            page: {
                                size: pageA4,
                                margin: { top: 1134, right: 1134, bottom: 1134, left: 1134, header: 708, footer: 708, gutter: 0 },
                                pageNumbers: { start: 1, formatType: 'decimal' }
                            }
                        },
                        footers: {
                            default: new D.Footer({
                                children: [new D.Paragraph({
                                    alignment: D.AlignmentType.RIGHT,
                                    children: [new D.TextRun({ children: [D.PageNumber.CURRENT], font: 'Calibri', size: 20 })]
                                })]
                            })
                        },
                        children: children
                    }
                ]
            });

            return D.Packer.toBlob(doc);
        }).then(function (blob) {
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
        limparPreviewUrls();
        blocos = [];

        var reader = new FileReader();
        reader.onload = function (e) {
            extrairPDF(e.target.result, function (pagina, total) {
                setStatus('Lendo página ' + pagina + ' de ' + total + '…');
            }).then(function (lista) {
                blocos = lista;
                renderPrevia();
                setStatus('');
                var nTexto = 0, nImg = 0;
                blocos.forEach(function (b) { if (b.tipo === 'imagem') nImg++; else nTexto++; });
                setMsg('PDF lido: ' + nTexto + ' blocos de texto e ' + nImg + ' imagem(ns) extraídos.', 'success');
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
        elAno = $('boletim-ano');
        elNumero = $('boletim-numero');
        elData = $('boletim-data');
        elPreview = $('boletim-preview');
        elMsg = $('boletim-msg');
        elStatus = $('boletim-status');
        elResumo = $('boletim-resumo');
        if (!elInput || !elLer || !elDocx) return;

        if (elData && !elData.value) elData.value = hojeIso();

        elLer.addEventListener('click', ler);
        elDocx.addEventListener('click', gerarDocx);
        elInput.addEventListener('change', function () {
            blocos = [];
            limparPreviewUrls();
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
