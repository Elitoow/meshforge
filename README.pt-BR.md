# MeshForge

**Ferramenta experimental no navegador para inspecionar GLB, visualizar modelos e comparar geometria.**

MeshForge lê arquivos binários glTF 2.0 (`.glb`) localmente. A ferramenta pré-visualiza malhas triangulares suportadas, inspeciona hierarquia e transformações da cena, materiais, limites, diagnósticos e contagens geométricas, compara modelos lado a lado e exporta relatórios JSON ou CSV.

![Tela do MeshForge inspecionando montagem sintética, hierarquia, métricas e limites](captures/01-assembly-inspector.png)

## Executar localmente

Requisitos: Node.js 20.11+ para testes/build e Python 3 para o servidor estático local opcional. O aplicativo estático não exige instalação de pacotes de runtime.

```powershell
npm ci
npm test
npm run build
npm run validate:build
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Abra `http://127.0.0.1:8000/`. Se a porta estiver ocupada, escolha outra porta local livre. Para o teste Chromium, instale uma vez o navegador de desenvolvimento com `npx playwright install chromium` e execute `npm run test:browser`. O servidor de teste valida o aplicativo compilado em `/meshforge/` e confere downloads reais de JSON/CSV. Ele não grava novas capturas, a menos que `MESHFORGE_WRITE_CAPTURES=1` seja definido explicitamente.

## Recursos

- Importação `.glb` por seletor de arquivos ou arrastar e soltar; limite de 50 MiB por arquivo.
- Pré-visualização WebGL interativa de triângulos, órbita, zoom, pan, ajuste, wireframe e limites visíveis.
- Hierarquia da cena com transforms matrix/TRS, estatísticas geométricas, materiais e metadados de textura/imagem.
- Métricas de múltiplos arquivos e comparação visual lado a lado; não gera LOD automaticamente.
- Downloads locais de relatórios JSON e CSV, com neutralização de fórmulas em nomes de arquivo.
- Exemplos sintéticos gerados por `npm run fixtures`.
- Sem analytics, upload, CDN, dependências de runtime ou busca automática de recursos externos.

## Arquitetura e limitações

O aplicativo é um site estático em HTML/CSS/JavaScript. O leitor GLB é um inspetor de subconjunto com limites, não o Khronos glTF Validator nem uma implementação completa da especificação. Suporta geometria triangular GLB 2.0 com buffers embutidos e transforms selecionados da cena. Buffers/imagens externos aparecem apenas como diagnóstico/metadado e nunca são buscados. Animações, skins, morph targets, overrides de accessors esparsos, decodificação dos pixels de textura e renderização de primitivas não triangulares não estão implementados. O limite de arquivo de 50 MiB e os limites de accessors/cena reduzem o trabalho de pré-visualização, mas não garantem uso de memória uniforme em todos os dispositivos. A renderização visual é limitada a 100.000 triângulos por modelo; os relatórios mantêm as contagens medidas dentro dos limites do parser.

Consulte [arquitetura](docs/ARCHITECTURE.md), [compatibilidade GLB](docs/GLB-COMPATIBILITY.md), [segurança](SECURITY.md) e [proveniência/licença](docs/PROVENANCE.md).

## CI e GitHub Pages

O CI executa testes unitários/regressivos, geração dos fixtures, build estático e fluxo Chromium. O deploy do Pages é separado e manual por `workflow_dispatch`. As GitHub Actions estão fixadas em SHAs completos. O site usa recursos locais com caminhos relativos e suporta subdiretório de repositório. Não se afirma que CI remoto ou Pages foram executados até que isso ocorra.

## Histórico do projeto

- **Publicação:** repositório criado em 2026-12-06.
- **Linha de origem:** As datas originais de desenvolvimento não foram verificadas; a data de criação do repositório é a única data verificada.
- **Último push verificado:** 2026-12-16. Estado: experimental.
- **Desenvolvimento e uso de IA:** A maior parte do código foi gerada com assistentes de IA (incluindo Codex, ChatGPT e Claude) sob a direção do autor; algumas partes foram escritas pelo autor. Não se reivindica autoria linha a linha. Contribuição do autor: requisitos, direção técnica, conhecimento do domínio, testes, avaliação de qualidade, integração e decisões.

## Licença e proveniência

A licença MIT incluída aplica-se somente ao código MeshForge e materiais sintéticos próprios autorizados pelo proprietário. Playwright é dependência apenas de desenvolvimento sob Apache-2.0; não é incluído no aplicativo. A implementação histórica não tem histórico Git completo, e o proprietário não pode confirmar se componentes de terceiros foram incorporados durante o desenvolvimento. A revisão limitada dos arquivos atuais não encontrou esses componentes, mas não prova sua ausência histórica. Consulte [avisos de terceiros](THIRD_PARTY_NOTICES.md). Esta candidata não foi publicada.

MeshForge faz inspeção estrutural e geométrica. Não é catálogo oficial, validador certificado ou substituto de QA especializado de assets.
