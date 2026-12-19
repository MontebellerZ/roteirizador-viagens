# Roteia

Planejador em português, feito com React, TypeScript e Vite. Não requer conta, backend ou chave de API.

## Usar

Abra `dist/index.html` no navegador após a compilação. É um HTML portátil, com o código, as fontes e as ilustrações incorporados. Outra opção é executar `yarn dev` e abrir o endereço mostrado pelo Vite.

- No primeiro acesso, a lista de viagens começa vazia. Use **Nova viagem** para começar ou **Importar** para abrir um backup JSON.
- Use a lua no topo para ativar o **modo escuro** e o sol para voltar ao **modo claro**. A preferência fica salva neste navegador, separada das viagens e dos backups JSON.
- Em **Nova viagem**, informe nome, região, período, viajantes, moeda e orçamento. O lápis edita a viagem. Alterar a moeda não faz conversão cambial.
- Adicione itens no roteiro. Clique numa linha para editar ou excluir. Os horários usam um mesmo fuso de referência; ajuste os horários se cruzar fusos.
- Cada trecho de transporte gera duas linhas no **Roteiro**: **Saída** e **Chegada**. A chegada aparece no dia e horário de destino, mesmo se o trecho atravessar a meia-noite. Outras atividades ficam entre as duas linhas conforme o horário. Ambas abrem o mesmo trecho, e o custo entra apenas na saída.
- A aba **Reservas** reúne as hospedagens e os veículos alugados do cenário. Eles continuam no roteiro, nos dias e horários correspondentes.
- Use **… → Duplicar cenário** para testar outra rota, transporte ou hospedagem. As cópias são independentes. **Comparar cenários** mostra valores, quilometragem, horários, hospedagens e tempo de deslocamento (sem intervalos entre trechos). É possível simular o mesmo número de pessoas sem alterar as viagens.

### Hospedagens

Cadastre em **Reservas → Nova hospedagem** ou em **Adicionar item → Hospedagem**. Em **Informar preço**, escolha **Por diária** ou **Valor total**. O total cobre a estadia inteira e não muda ao ajustar as datas. As duas opções permitem cobrar por grupo, pessoa, quarto ou tamanho do grupo. Por exemplo, R$ 600 pela estadia por quarto, para dois quartos, custam R$ 1.200 independentemente do número de noites.

O custo entra no dia do check-in. O check-out aparece no roteiro como um evento separado, sem custo. Cada cartão mostra as datas, as noites, o valor por noite (média no caso de valor total), o total e o valor por pessoa.

A lista **Noite a noite** indica a hospedagem de cada noite e aponta:

- **Sem hospedagem**: noites descobertas. **Adicionar** abre uma hospedagem já com as datas da lacuna.
- **Mais de uma hospedagem**: reservas sobrepostas na mesma noite.
- **Em trânsito**: um trecho de transporte que atravessa a noite, como um ônibus noturno. Não é tratado como erro, mas ainda é possível adicionar uma hospedagem.

Para marcar uma noite na casa de alguém, cadastre uma hospedagem com valor zero. Na comparação de cenários, as noites sem hospedagem nem trânsito aparecem em vermelho.

## Custos

O valor por pessoa é o total do cenário dividido pelo número de viajantes. Cada despesa pode ser cobrada pelo grupo, por pessoa, por quarto (arredondamento para cima) ou por tamanho do grupo. Neste último caso, cadastre o preço **total** para cada ocupação; os tamanhos não cadastrados usam o preço padrão. Multiplica-se o preço pela quantidade ou, em hospedagens por diária, pelas noites.

Para carro, o combustível de cada trecho custa `km ÷ consumo em km/l × preço por litro`. Somam-se os pedágios, o estacionamento e outros custos do trecho. O custo é compartilhado pelo grupo.

### Carro alugado

1. No cenário, abra **Reservas → Veículos alugados → Novo aluguel** e informe veículo, locadora, retirada e devolução. Em **Informar preço**, escolha como informar o custo fixo. Ele entra uma única vez em **Transporte**, no dia da retirada, mesmo sem nenhum trecho.
   - **Por diária**: `diárias × valor da diária + seguro total + taxas totais`. A sugestão é uma diária por período de 24 horas ou fração. Você pode ajustá-la à cotação da locadora.
   - **Valor total**: informe o preço final da locadora, já com seguro e taxas. O valor não muda ao alterar as datas.
2. Use **Adicionar trecho** no veículo ou **Adicionar item → Transporte → Carro alugado** e selecione o contrato. Também é possível criar um aluguel pelo formulário do trecho. Cada deslocamento tem seus próprios horários, locais, quilômetros, consumo, preço do litro, pedágios, estacionamento e outros custos. Cadastre a volta como outro trecho. A retirada e a devolução aparecem no roteiro sem acrescentar distância nem horas de deslocamento.
3. Em **Reservas → Veículos alugados**, confira o total fixo e os gastos dos trechos por veículo. Excluir o aluguel mantém os trechos e seus custos sem vínculo. Excluir um trecho não altera o contrato. Para comparar cotações, duplique o cenário e altere o aluguel na cópia.

Exemplo: 5 diárias de R$ 145 + R$ 100 de seguro + R$ 50 de taxas custam R$ 875 com o veículo parado. Um trecho de 120 km a 12 km/l, com litro a R$ 6 e R$ 15 de pedágio, adiciona R$ 75. Total: R$ 950.

Selecione **Carona** para um trecho gratuito. A distância é opcional, e a rota e o tempo continuam na comparação. Se quiser ajudar com despesas, marque **Vou ajudar com custos desta carona (opcional)**. Os campos começam zerados, inclusive em caronas antigas sem contribuição. Preencha só o que for pagar: por exemplo, se informar apenas R$ 15 em pedágios, o trecho custará R$ 15. Campos vazios contam como zero. Para calcular combustível, informe distância, consumo e preço por litro. Ao reabrir a carona, as contribuições salvas são mantidas.

## Mapa

Em um trecho de carro, informe origem e destino, clique em **Consultar rota de carro**, confira as localidades e aplique o resultado antes de salvar. A consulta envia os nomes ao [Photon](https://photon.komoot.io/) e as coordenadas ao [OSRM](https://project-osrm.org/). A visualização usa Leaflet e [OpenStreetMap](https://www.openstreetmap.org/copyright). São serviços públicos para uso ocasional, sem garantia de disponibilidade. O tempo não inclui paradas nem trânsito ao vivo. Para comparar um desvio, duplique o cenário e separe o trecho na cidade intermediária.

Os traçados aceitos ficam no backup. A consulta e o fundo do mapa precisam de internet; é possível preencher tudo manualmente sem conexão.

## Armazenamento e transferência

As alterações são gravadas no `localStorage` do navegador. Ele é específico do perfil e do endereço; ao abrir um HTML local, o comportamento pode variar por navegador e caminho. Mudar o arquivo de lugar, limpar dados ou usar navegação privada pode impedir recuperar viagens. Mantenha backups.

**Exportar** baixa todas as viagens em um JSON sem criptografia, incluindo notas e trajetos. No outro computador, abra o planejador e use **Importar**. A validação precede a confirmação, e a importação **substitui** os dados locais. Exporte os atuais antes, se necessário.

O aplicativo lê os dados locais e backups da versão 1 e exporta a versão 2. Cada cobrança antiga de diárias vira um aluguel. Confira a retirada e a devolução estimadas pelos trechos. Havendo só uma cobrança no cenário, todos os trechos de carro alugado são associados a ela. Com várias cobranças, os trechos sem diárias ficam disponíveis para vínculo manual.

## Publicação no GitHub Pages

O workflow [`deploy.yml`](.github/workflows/deploy.yml) roda a cada push na `main` (ou manualmente em **Actions → Deploy to GitHub Pages → Run workflow**): instala as dependências, executa `yarn lint`, `yarn test` e `yarn build`, e publica o `dist/index.html`. A página fica em `https://montebellerz.github.io/roteirizador-viagens/`.

Na primeira vez, abra **Settings → Pages** no repositório e escolha **Source: GitHub Actions**. Como o build gera um único HTML autossuficiente (`vite-plugin-singlefile`) e usa `base: './'`, ele funciona no subcaminho `/roteirizador-viagens/` sem outras configurações. Os dados ficam no `localStorage` do domínio `montebellerz.github.io`, com chaves próprias (`roteia.*`).

## Desenvolvimento

Com Node.js 22.13+ e Yarn Classic, execute `yarn install --frozen-lockfile`. Use `yarn dev` para desenvolvimento, `yarn test` para os cálculos e o formato de backup, `yarn lint` para análise estática e `yarn build` para verificar tipos e gerar o HTML portátil.
