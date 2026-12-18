# Missões diárias

App de tarefas diárias em forma de jogo para dois jogadores, num mapa néon do mundo inteiro.
Instala-se no iPhone pelo Safari (Partilhar → Adicionar ao ecrã principal).

## Ficheiros
- `index.html`: a app
- `config.js`: configuração do Firebase (sincronização entre telemóveis)
- `firestore.rules`: regras de segurança para colar no Firebase
- `sw.js`, `manifest.webmanifest`, `icon-*.png`: o que a torna instalável, com notificações e uso sem rede
- `lib/`: MapLibre GL JS (licença BSD-3, ver `lib/MAPLIBRE-LICENSE.txt`)
- `server/notify.js` e `.github/workflows/notificacoes.yml`: envio das notificações

## Mapa e moradas
- Mapa: [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://www.openmaptiles.org/), dados © [OpenStreetMap](https://www.openstreetmap.org/copyright)
- Pesquisa de moradas: [Photon](https://photon.komoot.io) (komoot), dados © OpenStreetMap

## Notificações
O GitHub Actions corre `server/notify.js` mais ou menos de 5 em 5 minutos. O script:
- envia os avisos que a app deixa em `rooms/{código}/events` (missão nova, missão cumprida, corrida ganha, prémio comprado);
- envia lembretes às 9h e às 20h (hora de Portugal) a quem ainda tem missões por fazer.

Para ligar:
1. Firebase → ⚙️ Definições do projeto → Contas de serviço → **Gerar nova chave privada** (descarrega um ficheiro JSON).
2. GitHub → este repositório → Settings → Secrets and variables → Actions → **New repository secret**:
   nome `FIREBASE_SERVICE_ACCOUNT`, valor: o conteúdo todo do ficheiro JSON.
3. GitHub → Actions → Notificações → **Run workflow** (a primeira vez cria as chaves das notificações).
4. Na app: Placar → Definições → Notificações.

O ficheiro JSON é secreto: não o ponhas no repositório nem o envies a ninguém.
