# MestreDocs: conceitos de logo (rodada 2, direção institucional)

Abra `preview.html` no navegador para ver todos os arquivos lado a lado, nos fundos certos.

A rodada 1 (mascote, capacete, laranja) foi descartada por não passar credibilidade. Esta rodada usa formas geométricas firmes, o azul-marinho da marca como cor principal e o verde só como sinal de "verificado/aprovado".

## Conceitos

| # | Pasta | Tipo | Ideia |
|---|-------|------|-------|
| 1 | `concept1-monograma/` | Lettermark | Folha de documento sólida com o M vazado e a dobra do canto em verde. Firme e moderno, no estilo de banco digital. |
| 2 | `concept2-verificado/` | Combinação | Documento em traço firme com um selo verde de verificação. Diz "documento confiável" sem precisar de texto. |
| 3 | `concept3-escudo/` | Emblema | Escudo sólido com um documento vazado e um sinal de conferido. Remete a segurança e garantia. |
| 4 | `concept4-medalhao/` | Emblema | Medalhão com anel fino e o M vazado, com o subtítulo "Documentos profissionais". Clássico, funciona como carimbo no rodapé dos PDFs. |

O nome aparece convertido em curvas (Cabinet Grotesk 500/800, a fonte do site), então os SVGs não dependem de fonte instalada.

## Arquivos

Padrão de nome: `mestredocs-logo-concept<N>-<layout>-<cor>.svg`

**Layouts:** `horizontal` (header, cartão de visita), `vertical` (redes sociais, capa), `square` (1:1, avatar), `icon` (só o símbolo), `text` (só o nome). Cada conceito também tem um `app-icon` (fundo claro com cantos arredondados) para favicon e ícone de app.

**Cores:**

| Variação | Use em | Cores |
|----------|--------|-------|
| `full-color` | fundos claros | azul-marinho `#15202b` e verde `#1e7f45` |
| `reversed` | fundos escuros | papel `#f7f8f6` e verde `#5fd08a` |
| `mono-dark` | impressão P&B, carimbos, fundos claros | só `#15202b` |
| `mono-light` | fundos escuros ou verdes, fotos | só `#ffffff` |

São 4 conceitos × 5 layouts × 4 cores = 80 arquivos, mais 4 ícones de app.

## Regras de uso

- **Área de respiro:** deixe em volta do logo, no mínimo, metade da altura do ícone livre de texto ou de outros elementos.
- **Tamanho mínimo:** 100 px de largura para o horizontal e 20 px para o ícone. O subtítulo do conceito 4 só fica legível a partir de 160 px de largura. Na impressão, 25 mm de largura.
- **Contraste:** em headers de site, mantenha contraste de 4.5:1 com o fundo. Sobre o verde da marca, use `mono-light`.
- **Não faça:** esticar ou distorcer, girar, trocar as cores fora da paleta, adicionar sombra ou brilho, aplicar sobre foto movimentada sem área de respiro, redesenhar ou separar partes do logo.

## Usando no site

```tsx
import logo from "@/assets/logo-mark.svg";
<img src={logo} alt="" className="h-10 w-10" />
```

```html
<link rel="icon" type="image/svg+xml" href="/icon.svg" />
```

Os SVGs dos conceitos 2 e 4 usam `<mask>` com id único por arquivo. Para colar mais de uma cópia inline na mesma página, troque o id; com `<img>`, não precisa.

## Exportando para PNG

```bash
# Inkscape
inkscape logo.svg --export-type=png --export-width=1024 -o logo.png
# ImageMagick
magick -background none -density 384 logo.svg logo.png
```

Para favicon `.ico`, gere PNGs de 16, 32 e 48 px a partir do `app-icon` e junte-os: `magick icon-16.png icon-32.png icon-48.png favicon.ico`.
