# The Theory section

Every show gets a fourth section, **Theory** (`notes.theory`), beside
Provenance, Critique and Strategy. It explains the show through the ideas of
one or two culture theorists or academics. Until now theory lived only in
the `theories` tag: 73 of the first 81 shows named no thinker in their text.

## What a Theory section is

- **180–380 words**, in the site's own plain voice.
- **Written for someone who has never read theory**: a student, or a
  reader who loves clothes but has never heard of the thinker. Assume
  nothing. Each section explains, in this order:
  1. **Who the thinker is**, in one line: their field and when they
     wrote ("Julia Kristeva, a French psychoanalyst and literary theorist,
     in 1980…").
  2. **The idea in plain words**, with every technical term defined the
     first time it appears ("the abject, meaning…"). If a word needs a
     dictionary, explain it or drop it.
  3. **An everyday example** of the idea away from fashion, so a reader
     can check they have understood it before it is applied ("the
     disgust most people feel at a hair in their food…").
  4. **Why it matters for clothes in general**: what the idea lets us
     see about dress that we would otherwise miss.
  5. **This show**, then the looks, then the limits (below).
- **One or two thinkers**, chosen because their ideas genuinely explain
  *this* show, not because they are famous. Name the work in the text with
  its year, in plain text (show text has no italics): "Dick Hebdige's
  Subculture: The Meaning of Style (1979)".
- **The idea in plain words**, then **tied to specific looks** ("look 14's
  safety-pinned seams…") with the reasoning: "…, because …".
- **Say where the idea stops fitting** when it does. A theory that explains
  half a show is more honest than one stretched over all of it.
- No name-dropping, no padding, no "engages with…" formula, no press names
  (the usual house style, docs/adding-a-show.md).
- The `theories` tag lists the frameworks the section actually uses.

## Sharing a thinker

Shows by different houses may share a thinker when the idea really fits both
(decided by the owner on 2 January 2027). The audit prints a note when a set
of theorists matches a show by another house, and it does not fail the show.
The angle must still differ: if Butler fits two shows, each section uses a
different part of her work, on what that particular show did. The same designer or brand may return to the same
thinkers, and the section can say so ("as in his 1999 show…").

Starting points by theme (a prompt, not a rule; many shows need someone
else entirely):

| Theme | Thinkers to consider |
|---|---|
| Changing the body | Butler, Grosz, Mary Douglas, Haraway, Bordo, Iris Marion Young, Merleau-Ponty |
| Who is looking | Mulvey, John Berger, Foucault (the gaze, discipline), Goffman, hooks |
| Street to runway | Hebdige, Stuart Hall, McRobbie, Polhemus, Thornton, Muñoz |
| Fashion vs fashion | Barthes, Baudrillard, Debord, Simmel, Lipovetsky, Caroline Evans, Vinken |
| Class and the market | Bourdieu, Veblen, Simmel, Marx, Sennett, Adorno |
| Race, place, empire | Fanon, Edward Said, Stuart Hall, Gilroy, Bhabha, Glissant, Mbembe |
| Technology and the future | Haraway, Walter Benjamin, Virilio, McLuhan, Latour, Braidotti |
| Time, memory, history | Walter Benjamin, Caroline Evans, Elizabeth Wilson, Warburg, Jameson |

## Research standard

Theory needs the same care as facts:

1. **Read a real source for each idea** before writing it: the book itself
   where it is readable (Internet Archive, a publisher's preview), or a
   scholarly account of it (Stanford Encyclopedia of Philosophy, a
   university press page, a peer-reviewed article). Not a blog summary.
2. **Add that source** to the show's `sources` with `type: "book"` (or
   `"article"`), and record **at least 2 claims** in
   `content/research/<id>.json` with `"in": "theory"`: what the thinker
   argued, and where you checked it.
3. **Only claim what the source supports.** If you cannot confirm what a
   thinker argued, choose another thinker or leave them out.
4. If no thinker genuinely fits, say so in the research file and choose the
   closest honest framing. Never force a connection.

`npm run audit` checks: the word count, a theorist from the list
(`THEORISTS` in `.github/scripts/audit-shows.mjs`; add a name there when a
show genuinely needs someone new), a cited work with its year, the two
theory claims and press names. When two houses share the same thinkers it
prints a note, which does not fail the show.

## Before you publish a section: the sense check

Read the section back against the photos and ask:

1. **Does the idea really apply?** Point to the looks it explains. If you
   can't, the thinker is wrong for this show.
2. **Is the thinker's idea stated correctly?** Check it against the source
   you recorded, not memory. Would a student of that thinker recognise it?
3. **Does it add something** the Critique and Strategy don't already say? A
   Theory section that restates the Critique with a name attached is not
   finished.
4. **Is every link argued?** Each connection has its "because", grounded in
   what the show actually did (cut, material, casting, staging, timing).
5. **Is it different** from the other houses' sections? Thinkers may be
   shared, the angle may not.
6. **Would a first-year student follow it?** Read it as someone who has
   never heard of the thinker. Every term is defined, the everyday example
   makes the idea click, and nothing relies on knowing the theory already.

If any answer is no, rewrite or choose another thinker.

## Rollout (order agreed with the editor)

1. **Site support (done):** the Theory tab (04) on every show, the show
   pages, search, labels in all languages, and the audit checks. Shows
   without the section simply don't show the tab.
2. **Finish the current round of new shows**, then stop adding shows.
3. **Backfill every existing show next**, before any new shows. On the day
   the backfill starts, set `THEORY_REQUIRED_FROM` in
   `.github/scripts/audit-shows.mjs` to that date, so anything published
   from then on must have one. Work in batches of about 8, theme by theme,
   so thinkers are spread deliberately: research, write, sense check,
   `npm run audit`, `npm run verify-deploy`, push. Log each batch in
   Progress below.
4. **When every show has one** (done 25 December 2026, batch 6b-4), make
   `theory` required in `content/entry.schema.json` (done), then **resume
   the new-show rounds** from
   docs/show-plan.md, each new show written with its Theory section from
   the start.

Batch 1 (Street to runway) was written before the newcomer rule above and
will be expanded to it in a later pass.

## Progress

| Batch | Shows | Thinkers used |
|---|---|---|
| 1 (24 Dec 2026) | Street to runway, all 8: Perry Ellis SS93, Raf Simons AW01, Undercover SS03, Gucci AW15, Ann Demeulemeester SS97, Craig Green SS15, Haider Ackermann AW14, JW Anderson AW22 | Hebdige, Thornton (with Bourdieu), Kristeva, Butler, Iris Marion Young, Flügel, Entwistle, Walter Benjamin |
| 2 (24 Dec 2026) | Borders and belonging, all 8, the first written to the newcomer rule: Hussein Chalayan AW00, John Galliano AW94, Jacquemus SS20, Issey Miyake SS95, Pyer Moss SS19, Elie Saab AW03 Couture, Dries Van Noten SS15, Xuly Bët SS95 | Arendt, Edward Said, Baudrillard, Ingold, Du Bois, Veblen, Bakhtin, de Certeau |
| Round 9 (24 Dec 2026) | New shows, written with Theory from the start: Louis Vuitton AW17, Gosha Rubchinskiy AW17, Molly Goddard AW17, Erdem AW17 | Simmel, Appadurai, Mulvey, Bhabha |
| 3 (24 Dec 2026) | Technology and the future, all 6, to the newcomer rule: Balenciaga SS07, Hussein Chalayan SS07, Gucci AW18, Loewe SS23, Alexander McQueen SS10, Proenza Schouler AW13 | Merleau-Ponty, Lipovetsky, Haraway, Freud, McLuhan, Sennett |
| 4a (24 Dec 2026) | Who is looking, first 7 of 13, to the newcomer rule: Thom Browne AW12, Chanel SS15, Christian Dior SS17, Dolce & Gabbana AW15, Romeo Gigli SS90, Gucci AW95, Christopher Kane SS07 | Caroline Evans, Debord, McRobbie, de Beauvoir, Elizabeth Wilson, Valerie Steele, Sontag |
| 4b (24 Dec 2026) | Who is looking, last 6 of 13, to the newcomer rule: Calvin Klein SS94, Marc Jacobs SS08, Prada SS96, Simone Rocha AW23, Walter Van Beirendonck AW16, Versace AW91 | Bordo, Goffman, Eco, Raymond Williams, Ngai, Barthes |
| Round 10 (24 Dec 2026) | New London shows, written with Theory from the start: Yaku SS27, Alexander McQueen SS27, Mulberry SS27, Burberry SS27 | Stuart Hall, Caillois, Polhemus, Laver |
| 5a (24 Dec 2026) | Changing the body, first 7 of 21, to the newcomer rule: Alexander McQueen SS99, Thierry Mugler AW95, Rick Owens SS14, Comme des Garçons SS97, Jean Paul Gaultier SS94, Schiaparelli SS21 Couture, Iris van Herpen AW11 Couture | Grosz, Kracauer, Mauss, Mary Douglas, Jameson, Lacan, Braidotti |
| 5b (24 Dec 2026) | Changing the body, next 8 of 21, to the newcomer rule: Celine SS10, Valentino AW22, Miu Miu SS22, Givenchy AW15, Coperni SS23, Bottega Veneta AW19, Jil Sander SS11, Chromat SS20 | Svendsen, Batchelor (added to the audit list), Foucault, hooks, Heidegger, Marx, Vinken, Sara Ahmed |
| Round 11 (24 Dec 2026) | New London shows, written with Theory from the start: Simone Rocha SS27, Erdem SS27, Richard Quinn SS27, Harris Reed SS27 | Warburg, Riviere (with Freud, added to the audit list), Bataille, Derrida |
| 6a (25 Dec 2026) | Changing the body, last 6 of 21, to the newcomer rule: Alexander McQueen SS01, Thierry Mugler SS97 Couture, Hussein Chalayan SS98, Olivier Theyskens AW98, Yeezy AW15, Rick Owens SS16 | Foucault with Lacan, Deleuze with Guattari, Fanon, Lévi-Strauss, Adorno, Irigaray |
| Round 12 (25 Dec 2026) | New London shows, written with Theory from the start: Chopova Lowena SS27, Stefan Cooke SS27, Labrum London SS27, Mowalola SS27 | Granata with Bakhtin, Foucault with Craik, Gilroy, Nietzsche |
| 6b-1 (25 Dec 2026) | Fashion vs fashion, first 7 of 25, to the newcomer rule: John Galliano for Dior SS00 Couture, Yohji Yamamoto AW98, Viktor & Rolf AW99 Couture, Helmut Lang AW98, Moschino AW14, Maison Martin Margiela AW00, Vivienne Westwood AW81 | Spivak, Kawamura, Geczy with Karaminas, Virilio, Bauman, Halberstam, Breward |
| Round 13 (25 Dec 2026) | New London shows, written with Theory from the start: Bora Aksu SS27, Di Petsa SS27, Emilia Wickstead SS27, Edeline Lee SS27 | Cixous, Iris Marion Young with Kristeva, Lefebvre, Arendt with Goffman |
| 6b-2 (25 Dec 2026) | Fashion vs fashion, next 7 of 25, to the newcomer rule: Gareth Pugh AW06, Miguel Adrover AW00, Vetements AW15, Hood By Air AW14, Junya Watanabe AW15, Marine Serre SS20, Chanel AW14 | Baudelaire, Walter Benjamin with Hebdige, Rancière, Muñoz, Deleuze, Jane Bennett, Baudrillard with Veblen |
| Round 14 (25 Dec 2026) | New London shows, written with Theory from the start: Aaron Esh SS27, Alessandra Rich SS27, Tolu Coker SS27, Patrick McDowell SS27 | Bourdieu, John Berger, Berlant, Sara Ahmed with Svendsen |
| 6b-3 (25 Dec 2026) | Fashion vs fashion, next 6 of 25, to the newcomer rule: Louis Vuitton SS08, Calvin Klein AW17, Saint Laurent AW13, Vivienne Westwood AW93, Givenchy SS97, Hermès AW98 | Walter Benjamin with Jameson, Lyotard, Thornton with Laver, Simmel with Breward, Bourdieu with Kawamura, Veblen with Sennett |
| 6b-4 (25 Dec 2026) | Fashion vs fashion, last 5 of 25, to the newcomer rule: Armani Privé SS05, Valentino SS08, Christian Lacroix AW09, Lanvin SS16, Balenciaga AW16. Every show now has Theory, and the schema requires it | Debord with Goffman, Svendsen with Lipovetsky, Marx with Mauss, Sennett with Baudrillard, Simmel with Polhemus |
| Round 15 (25 Dec 2026) | New London shows, written with Theory from the start: Eudon Choi SS27, Petra Fagerström SS27, Oscar Ouyang SS27, Charlie Constantinou SS27 | Heidegger with Merleau-Ponty, Haraway with Riviere, Hebdige with Thornton, Bhabha with Glissant |
| Round 16 (25 Dec 2026) | New shows, leaning to menswear and mixed casts, written with Theory from the start: Matières Fécales AW25, Matières Fécales AW26, Martine Rose SS19, Willy Chavarria SS26 | Stryker, Gramsci, Gilroy, Anzaldúa |
| Round 17 (25 Dec 2026) | Earlier London shows added next to the SS27 ones, written with Theory from the start: Richard Quinn AW18, Chopova Lowena SS23, Stefan Cooke SS20, Tolu Coker AW26 | Agamben, Latour, Sedgwick, Crenshaw |
| Round 18 (26 Dec 2026) | The last two earlier London shows added next to the SS27 ones, written with Theory from the start: Labrum London SS24, Patrick McDowell SS26 | Saidiya Hartman, Freud with Derrida |
| Round 19 (26 Dec 2026) | New London shows, written with Theory from the start: Mithridate AW26, Fashion East menswear AW19, Pauline Dujancourt AW25, 5000 AW25 | Appiah, Howard Becker, Rozsika Parker, Henry Louis Gates |
| Round 20 (26 Dec 2026) | New shows, written with Theory from the start: Francesca Lake SS27, Dsquared2 AW15, Fendi couture AW16, Fendi AW19 | Carolyn Cooper, Philip Deloria, Pierre Nora, Foucault with Barthes |
| Round 21 (26 Dec 2026) | New shows, written with Theory from the start: Off-White SS18, Y/Project SS18, Sacai SS19, Telfar AW19 | Nicolas Bourriaud, Alison Lurie, Koichi Iwabuchi, Elias Canetti |
| Mark Fast (26 Dec 2026) | New show, written with Theory from the start: Mark Fast SS10 | Paolo Volonté |
| Round 22 (26 Dec 2026) | New shows, written with Theory from the start: Bode SS20, Kenzo AW22, Diesel AW23, Wales Bonner AW23, Fear of God AW23, Chloé AW24, Tom Ford AW25, Ralph Lauren AW18 | Svetlana Boym, Dorinne Kondo, Gayle Rubin, Brent Hayes Edwards, Christina Sharpe, Elizabeth Wilson with Luc Boltanski and Ève Chiapello, Anne Hollander, Eric Hobsbawm |
| Round 23 (26 Dec 2026) | New shows, written with Theory from the start: Noir Kei Ninomiya AW18, Paco Rabanne SS20, Donna Karan AW14, Acne Studios AW15, Alexander Wang AW14, Altuzarra SS14, Anna Sui SS94, Balmain SS22 | Jun'ichirō Tanizaki, Ernst Bloch, Henri Bergson, Raewyn Connell, Ulrich Beck, Yuriko Saito, Johan Huizinga, Émile Durkheim |
| Round 24 (26 Dec 2026) | New shows, written with Theory from the start: Missoni AW17, Carolina Herrera AW18, Courrèges SS23, Ermenegildo Zegna SS20, Max Mara AW17, Salvatore Ferragamo SS23, Trussardi AW22, Stella McCartney SS22 | Nancy Fraser, Norbert Elias, Hartmut Rosa, Michael Thompson, Saba Mahmood, Max Weber, Aleida Assmann, Anna Tsing |
| Round 25 (26 Dec 2026) | New shows, written with Theory from the start: Yves Saint Laurent AW65, Alexander McQueen AW06, Louis Vuitton SS19, Guo Pei AW19, Kenneth Ize AW20, Maison Margiela SS24, Chanel SS26, Christian Dior SS26 | Rosalind Krauss, Judith Butler with Eric Hobsbawm, Sara Ahmed with Pierre Bourdieu, Ernest Becker, Achille Mbembe, Heinrich von Kleist, Hans-Georg Gadamer, Harold Bloom |
| Round 26 (27 Dec 2026) | New shows, written with Theory from the start: Jean Paul Gaultier SS20, Chanel AW19, Thebe Magugu AW20, Pyer Moss AW21, Balenciaga AW22, Anrealage AW23, Raf Simons SS23, Christian Dior AW23 | Linda Hutcheon, Ernst Kantorowicz, Njabulo Ndebele, Rayvon Fouché, Edmund Burke, Jakob von Uexküll, Victor Turner, Edward Said with Gayatri Spivak |
| Round 27 (27 Dec 2026) | New shows, written with Theory from the start: Christian Dior AW00, Undercover SS24, Moschino SS21, Schiaparelli SS23, Marc Jacobs SS17, Rahul Mishra SS20, Balenciaga AW21, Gucci SS20 | Benedict Anderson, Robert Pogue Harrison, Susan Stewart, Carol J. Adams, Kobena Mercer, E. F. Schumacher, Ian Bogost, Erving Goffman |
| Round 28 (27 Dec 2026) | New shows, written with Theory from the start: Valentino SS16, Celine SS19, Burberry AW19, Tomo Koizumi AW19, Comme des Garçons Homme Plus AW20, Christopher John Rogers SS20, JW Anderson SS21, Lagos Space Programme AW25 | V. Y. Mudimbe, Albert Hirschman, W. K. Wimsatt with Monroe Beardsley, Gaston Bachelard, Matthew Strohl with C. Thi Nguyen, Audre Lorde, Juhani Pallasmaa, Oyèrónkẹ́ Oyěwùmí |
| Round 29 (27 Dec 2026) | New shows, written with Theory from the start: Saint Laurent SS13, Rick Owens AW15, Oscar de la Renta AW17, Kiko Kostadinov SS19, Charles Jeffrey Loverboy AW19, Michael Kors AW21, Bottega Veneta AW22, Lukhanyo Mdingi SS23, Etro SS23, Luar AW23 | Nelson Goodman, Martha Nussbaum, J. L. Austin, Arlie Hochschild, Esther Newton, Maurice Halbwachs, Arthur C. Danto, Mogobe Ramose, Adolf Loos, Monica L. Miller |
| Round 30 (27 Dec 2026) | New shows, written with Theory from the start: Dilara Findikoglu AW23, Robert Wun SS24, Gaurav Gupta SS24, Collina Strada AW24, Susan Fang AW24, Valentino SS25, Duran Lantink AW25, Balenciaga SS26, Loewe SS26, Wooyoungmi AW23 | Silvia Federici, Noël Carroll, Abhinavagupta, Leslie Heywood, Peter Sloterdijk, Carolyn Steedman, Bernard Rudofsky, Laozi, David Pye, Sun Jung |
| Round 31 (28 Dec 2026) | New shows, written with Theory from the start: Roberto Cavalli SS25, Tod's AW24, Ganni SS25, Khaite AW23, Toga SS16, Roksanda SS20, Paolo Carzana AW25, Natasha Zinko SS24, Yuhan Wang AW20, Barragán SS23 | Diana Taylor, Marc Augé, Ursula K. Le Guin, Steven Lukes, Goethe, Josef Albers, Simone Weil, Thomas Nail, Philippe Ariès, Richard Dyer |
| Round 32 (28 Dec 2026) | New shows, written with Theory from the start: Prada SS08, Maison Margiela SS09, Pedro Lourenço AW10, Alaïa SS22, Balenciaga SS22, Masha Popova SS24, Talia Byre AW23, Loro Piana AW24, Brunello Cucinelli SS26, Louis Vuitton menswear SS24 | E. H. Gombrich, Emmanuel Levinas, Oswald de Andrade, T. S. Eliot, Daniel Boorstin, Jeffrey Jerome Cohen, Kathleen Rowe, Igor Kopytoff, John Ruskin, P. David Marshall |
| Round 33 (28 Dec 2026) | New shows, written with Theory from the start: Moschino SS91, Alaïa SS91, Chanel AW91, Thierry Mugler SS92, Versace AW92, Maison Margiela SS97, Alexander McQueen SS97, Philip Treacy AW97, Louis Vuitton AW98, Raf Simons SS98 | Slavoj Žižek, Denise Scott Brown, Tricia Rose, Richard Slotkin, Carole Vance, Georges Canguilhem, Hal Foster, Alfred Gell, Elizabeth Currid-Halkett, Erik Erikson |
| Round 34 (28 Dec 2026) | New shows, written with Theory from the start: Isaac Mizrahi AW94, Todd Oldham SS95, Martine Sitbon AW97, Alexander McQueen AW96, Helmut Lang AW94, Marni SS99, Comme des Garçons AW95, Givenchy AW95, Dolce & Gabbana SS13, Yeezy SS17 | Fatimah Tobing Rony, Clement Greenberg, Catherine Spooner, René Girard, Gottfried Semper, Peter Stallybrass, Sharon Kinsella, Arnold van Gennep, Adrienne Childs, Claire Bishop |
| Round 35 (28 Dec 2026) | New show, written with Theory from the start: Christian Dior couture AW00 (Terry Castle) | shows/round-35 |
| Round 36, first half (1 Jan 2027) | New shows, written with Theory from the start: Alexander McQueen SS05 and AW09, Comme des Garçons AW12, Thom Browne SS18, Vivienne Westwood SS13, Sonia Rykiel SS09, Givenchy SS22, Miguel Adrover AW01, Louis Vuitton menswear AW21 | this round |
| Round 36, second half (1 Jan 2027) | New shows, written with Theory from the start: Hood By Air SS17, Imitation of Christ SS01, Christian Dior couture SS98 and SS03, Telfar SS20, Collina Strada SS20, Marine Serre AW19, Walter Van Beirendonck AW14, Eckhaus Latta SS18, Alexander McQueen AW98 | this round |
| Round 37 (1 Jan 2027) | New shows, written with Theory from the start: Imane Ayissi couture SS20, Valentino couture SS19, JW Anderson menswear AW13, Vetements SS20, Gabriela Hearst SS20, Gucci SS23, Elena Velez SS24, Wales Bonner SS17, Avavav AW24, Batsheva AW24 | this round |
| Round 38 (1 Jan 2027) | New shows, written with Theory from the start: Gucci AW04, Saint Laurent couture SS02, Louis Vuitton SS14, Comme des Garçons AW05, Viktor & Rolf couture AW15, Ashish SS17, Bethany Williams SS20, Botter AW20, Stella Jean SS16, Who Decides War SS23 | this round |
| Round 39 (2 Jan 2027) | New shows, written with Theory from the start: Junya Watanabe AW00, Dior couture SS07, Rodarte SS10, Manish Arora SS12, Christian Siriano SS17, Prabal Gurung AW17, Gypsy Sport SS18, Versace SS18, Dior Homme SS19, Iris van Herpen couture SS20, Doublet AW20, Vaquera AW22, Sunnei AW23 | this round |
| Round 40 (2 Jan 2027) | New shows, written with Theory from the start: Dior Homme AW05 (Simon Frith), FILIPINXT AW25 (Pascale Casanova) | done |
