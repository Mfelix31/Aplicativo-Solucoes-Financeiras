# Ramo `dados`

Guarda só os dados atualizados por automação, fora do histórico do `main`:

- `ibovespa.json`: fechamento diário do Ibovespa (B3). É gravado nos dias úteis pela rotina `.github/workflows/ibovespa.yml` do `main`, que roda `scripts/atualizar-ibovespa.js`.

A página inicial lê este arquivo direto daqui (`raw.githubusercontent.com/.../dados/ibovespa.json`). Se não conseguir, usa a cópia de `dados/ibovespa.json` publicada com o site, que fica parada na data da última publicação e aparece como "sem atualização desde …" depois de 7 dias.

Não edite à mão: a rotina recusa gravar um fechamento mais antigo que o guardado.
