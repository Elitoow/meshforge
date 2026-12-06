# MeshForge

**Ferramenta experimental no navegador para inspecionar, visualizar e comparar geometria GLB.**

Kit baseado no navegador para inspeção de GLB, visualização e comparação geométrica voltado ao desenvolvimento de jogos.

**Playground planejado:** [elitoow.github.io/meshforge](https://elitoow.github.io/meshforge/) — ainda não implantado. Quando hospedado, o playground não exigirá instalação.

O MeshForge lê arquivos binary glTF 2.0 (`.glb`) localmente no navegador. Ele pré-visualiza malhas triangulares compatíveis, inspeciona nós, malhas, materiais, limites e contagens geométricas, compara modelos carregados e exporta relatórios JSON ou CSV.

## Execução local

Requisitos: Python 3 para o servidor estático opcional e Node.js 20.11 ou superior somente para executar testes e regenerar fixtures.

No Windows, execute `start_meshforge.bat`. Ele inicia um servidor restrito ao loopback e abre o navegador. Alternativamente:

```powershell
python -m http.server 8893 --bind 127.0.0.1
```

Depois acesse `http://127.0.0.1:8893/`. Não é necessária conta, nuvem, CDN ou instalação de pacote em tempo de execução. Os arquivos importados são processados no navegador e não são enviados.

## Inspeção e comparação

- Selecione arquivos GLB ou arraste-os para a área de assets (limite de 50 MB por arquivo).
- Gire arrastando, amplie com a roda, mova com Shift-arrastar e redefina com **Fit view**.
- Ative **Wireframe** ou **Side by side** (os dois primeiros arquivos carregados).
- Consulte hierarquia da cena, malhas, materiais, referências a texturas, diagnósticos, limites mundiais calculados e contagens de geometria da cena.
- Exporte o conjunto atual como JSON ou CSV.

Os GLBs de demonstração são sintéticos e gerados por `npm run fixtures`. Buffers e imagens externos não são buscados. URIs de textura aparecem apenas como metadados.

## Testes e pacote estático

```powershell
npm ci
npm test
npx playwright install chromium
npm run test:browser
npm run build
```

O teste Chromium exercita rotas em subcaminho, importação, renderização, comparação, downloads JSON/CSV, layout móvel, erros de console e requisições externas. Ele grava capturas reais em `captures/`. Os arquivos estáticos prontos para Pages são gravados em `dist/`. Esses comandos requerem Node.js 20.11 ou superior.

## Escopo e limites

O parser realiza verificações estruturais e geométricas limitadas. Ele **não** é um validador de conformidade Khronos glTF. Consulte [`docs/GLB-COMPATIBILITY.md`](docs/GLB-COMPATIBILITY.md) e [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). O desenho na viewport é limitado a 100.000 triângulos por modelo; as estatísticas incluem a geometria decodificada mantida dentro dos limites da cena. Se um limite da cena for atingido, um diagnóstico identifica a contagem como parcial. Animações, skinning, morph targets, overrides de sparse accessors, recursos externos `.gltf`, renderização de texturas e desenho que não seja triangular não estão implementados. Não há simplificação de malhas. Comparações mostram contagens medidas e não inferem função LOD.

## Procedência e licença

O aplicativo, shaders, gerador de fixtures, GLBs sintéticos, testes e documentação foram desenvolvidos sob a direção do proprietário e estão licenciados sob MIT. Componentes de desenvolvimento e CI de terceiros mantêm suas próprias licenças; consulte [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). Nenhum modelo privado/proprietário está incluído. Não se declara equivalência histórica com PROPS-GLB01 ou P05.

Este candidato ainda não foi publicado.
