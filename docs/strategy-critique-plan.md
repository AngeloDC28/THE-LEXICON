# Strategy and Critique, second format

From 25 December 2026, **Strategy** is the show's business case and
**Critique** is the site's own opinion. How the clothes were made and staged
moves into **Provenance**. Balenciaga AW16 (`balenciaga-aw16`) is the model
show: read it before writing.

## Provenance: what happened (90–350 words)

The record of the show: date, venue, who made it (designer, set, music,
makers), what was shown and how, including how the collection was built and
staged where sources describe it, and how it was received at the time.
Facts only. The making and staging detail that used to sit in Strategy goes
here.

## Strategy: the business case (120–300 words)

One question: **what was this show for, and did it work?** Written like a
consultant's brief, in plain prose (no headings or bullet points in the
text), roughly in this order:

1. **Position.** Where the house stood going in: a new designer, a
   turnaround, a heritage reset, an independent label needing attention, a
   group's growth brand. Who it wanted to reach.
2. **PR.** How the show was built to be talked about: venue, casting, front
   row, invitations, the image or moment designed to travel.
3. **Marketing and product.** What it was selling beyond the runway:
   accessories, a category push (bags, shoes, fragrance), a collaboration, a
   logo revival, see-now-buy-now, the campaign or stores that followed.
4. **Outcome.** What happened next: sales or growth the company or a reliable
   source reported, a buyout, a hire or departure, stockists, a
   repositioning, or no visible effect.
5. **Verdict.** The last paragraph is a short consultant's call: did the
   strategy work, and what did it cost the brand creatively or
   commercially, with the reason.

**Sourcing business claims.** Figures, growth, sales, owners and deals need a
source like any fact: company reports and press releases first (Kering,
LVMH, Richemont, Prada Group, OTB, Capri, Tapestry, Puig investor pages),
then business reporting. Record them as claims with `"in": "strategy"`.
Never invent or round up a number, and never present an analyst's estimate as
a reported figure. Where no business data exists (most 1980s and 1990s
shows, most young London labels), reason from what is visible and say so:
"the bag got three exits and the closing look, which suggests it was the
product the show was built to sell". A company may be named as the source of
its own figures ("Kering reported…"): it is a participant, not press.

## Critique: the site's opinion (120–300 words)

The site's own critic, not a digest of reviews.

1. **Open with a verdict** in the first sentence: a success, overrated, a
   brilliant failure, more important than good, a commercial triumph and a
   thin collection.
2. **Test the received view.** If the show is celebrated, ask whether it
   earns it. If it was panned, ask whether it was misjudged.
3. **Name the weak spots** directly: looks that don't work, an idea repeated
   until it becomes a formula, staging that covers for thin design, a hit
   borrowed rather than built.
4. **Credit what works**, specifically.
5. **Judge its legacy**, and whether that legacy was good for fashion.

Rules that do not change: every opinion gives its reason ("…, because …"),
grounded in what the show did; opinion stays separate from fact; sharp about
the work, never personal about people; no press names (the critics' views may
be kept, rewritten as the site's own argued view); no film framing.

## Backfill

Every show is rewritten to this format in batches, alongside new shows. When
a show is done, add its id to `content/format-v2.json`. `npm run audit`
counts the shows still on the old format, and fails any show published on or
after 2026-12-26 that is not on the list.

Order (changed 2026-12-26): finish every rewrite before adding more new
shows, then return to new shows in show-plan.md order. Rewrite newest first,
16 shows to a batch, with one build, test and push per batch. Keep the
business research to one or two searches per brand and reuse it across that
brand's shows. Where no real business data turns up, say in the text that the
outcome is reasoned from what can be seen, and move on.

## Progress

- 2026-12-25: format agreed; balenciaga-aw16 rewritten as the model.
- 2026-12-25: batch 1, the eight newest shows (Aaron Esh, Alessandra Rich,
  Tolu Coker, Patrick McDowell, Eudon Choi, Petra Fagerström, Oscar Ouyang
  and Charlie Constantinou, all SS27). None of the eight labels publishes
  sales figures, so each Strategy says so and reasons from awards, grants,
  stockists, prices and partners. The one reported figure is the AllSaints
  Group's revenue. 9 shows on the new format.
- 2026-12-25: round 16, four new shows written in this format from the
  start (Matières Fécales AW25 and AW26, Martine Rose SS19, Willy Chavarria
  SS26). None of the three labels publishes sales, so the outcomes rest on
  sourced investments, stockist counts, prices, commissions and
  appointments. 13 shows on the new format.
- 2026-12-25: round 17, four earlier London shows written in this format from
  the start (Richard Quinn AW18, Chopova Lowena SS23, Stefan Cooke SS20,
  Tolu Coker AW26). None of the labels publishes sales, so the outcomes rest
  on orders, stockist counts, partners, prices and awards. 17 shows on the
  new format.
- 2026-12-26: round 18, two earlier London shows written in this format from
  the start (Labrum London SS24, Patrick McDowell SS26). Neither label
  publishes sales, so the outcomes rest on awards, partners, run sizes,
  prices and stockists. 19 shows on the new format.
- 2026-12-26: batch 2, eight SS27 London shows (Yaku, McQueen, Mulberry,
  Burberry, Simone Rocha, Erdem, Richard Quinn, Harris Reed). Burberry and
  Mulberry rest on the companies' own half-year results. Both periods closed
  within days of the shows, so the text says the figures measure the plan
  and not the collection. Kering gives no McQueen sales, so the estimate used
  is labelled as an outside one, and the entry now records that McGirr left
  in October 2026. The other five labels publish no sales figures, so their
  outcomes rest on shops, stockists, partners and appointments. 27 shows on
  the new format.
- 2026-12-26: batch 3, eight more SS27 London shows (Chopova Lowena, Stefan
  Cooke, Labrum London, Mowalola, Bora Aksu, Di Petsa, Emilia Wickstead,
  Edeline Lee). None of the labels publishes sales, so the outcomes rest on
  shops, stockists, partners, launch prices and awards, and each text says
  so. The Bora Aksu shop count comes from an undated page and the text says
  that too. The Stefan Cooke entry said the label had held no physical show
  since before the pandemic. It had a runway show in September 2023, so the
  text is corrected and the conflict recorded. 35 shows on the new format.
- 2026-12-26: batch 4, sixteen shows from SS23 back to AW17 (Loewe, Coperni,
  Simone Rocha, Valentino, Miu Miu, JW Anderson, Schiaparelli, Marine Serre,
  Chromat, Jacquemus, Bottega Veneta, Pyer Moss, Gucci, Calvin Klein, Dior,
  Louis Vuitton). Company results cover Loewe's parent, Valentino, Miu Miu,
  Bottega Veneta, Gucci, Calvin Klein, Dior and Louis Vuitton. They measure a
  year or a house, never one show, and each text says what they leave out.
  The Coperni and Jacquemus figures are outside estimates or the founders'
  own words. The first batch of 16. 51 shows on the new format.
- 2026-12-26: batch 5, sixteen shows from AW17 back to SS14 (Gosha
  Rubchinskiy, Molly Goddard, Erdem, Rick Owens SS16 and SS14, Lanvin, Walter
  Van Beirendonck, Vetements, Junya Watanabe, Craig Green, Givenchy, Dries Van
  Noten, Chanel, Gucci, Yeezy, Dolce & Gabbana). Watanabe has no business
  figures and the text reasons from what is visible. Goddard, Erdem, Green,
  Van Beirendonck and Vetements publish no sales, so they rest on stockists,
  partners, prizes and the designers' own words. The Givenchy, Chanel, Gucci
  and Dolce figures measure a year or a group, never one show. Early Vetements
  stockist counts disagree and the conflict is recorded. 67 shows on the new
  format.
- 2026-12-26: batch 6, sixteen shows from AW14 back to SS07 (Ackermann, Chanel,
  Hood By Air, Moschino, Proenza Schouler, Saint Laurent, Thom Browne, Iris van
  Herpen, Jil Sander, Céline, McQueen, Lacroix, Marc Jacobs, Valentino, Louis
  Vuitton, Balenciaga). Marc Jacobs has no business figures and the text reasons
  from what is visible. Company and group figures (Aeffe, Chanel, Saint Laurent,
  LVMH, PPR, Valentino Fashion Group) measure a year or a group, never one show,
  and each text says so. The Céline sales figures are a later trade account that
  names no source. 83 shows on the new format.
- 2026-12-26, batch 7: chalayan-ss07, kane-ss07, pugh-aw06, armani-prive-ss05,
  saab-aw03, undercover-ss03, simons-aw01, mcqueen-ss01, adrover-aw00,
  chalayan-aw00, margiela-aw00, galliano-dior-ss00, viktor-rolf-aw99,
  mcqueen-ss99, hermes-aw98, lang-aw98. Company and group figures (Armani, Dior
  Couture, Hermès) measure a year and not a show, and each text says so. Where a
  later sale or investment is the only outcome on record (Chalayan, Kane, McQueen,
  Margiela, Lang), the text does not tie it to the collection. 99 shows on the
  new format.
- 2026-12-26, batch 8: theyskens-aw98, yamamoto-aw98, chalayan-ss98,
  demeulemeester-ss97, garcons-ss97, givenchy-ss97, mugler-ss97, prada-ss96,
  gucci-aw95, mugler-aw95, miyake-ss95, xuly-bet-ss95, galliano-aw94,
  gaultier-ss94, klein-ss94, westwood-aw93. Most figures describe a company in
  a later or earlier year, and each text says so. Where no sales figure was
  found the text says that. Miyake's Pleats Please date now follows the
  company's own history (early 1994). 115 shows on the new format.
- 2026-12-26, batch 9: perry-ellis-ss93, versace-aw91, gigli-ss90,
  westwood-aw81. Company figures (Versace, Gigli) cover years and not this
  show, and each text says so. The rewrite backlog is finished: all 119 shows
  are on the new format.
- 2026-12-26: round 19, four new London shows written in this format from
  the start (mithridate-aw26, fashion-east-aw19, dujancourt-aw25,
  5000-aw25). None publishes sales, so the outcomes rest on shops, prizes,
  team size and support. 123 shows on the new format.
- 2026-12-26: round 20, four new shows written in this format from the
  start (lake-ss27, dsquared2-aw15, fendi-aw16, fendi-aw19). Dsquared2 has
  a sourced turnover, Fendi only broad results from its parent group, and
  Francesca Lake publishes nothing. 127 shows on the new format.
- 2026-12-26: round 21, four new shows written in this format from the
  start (off-white-ss18, y-project-ss18, sacai-ss19, telfar-aw19). Telfar,
  Y/Project and the parent group of Off-White have sourced sales. Sacai
  publishes none. 131 shows on the new format.
- 2026-12-26: fast-ss10, a new show written in this format from the start.
  No sales figures are published, and the text says so. 132 shows on the new
  format.
- 2026-12-26: round 22, eight new shows written in this format from the
  start (bode-ss20, kenzo-aw22, diesel-aw23, wales-bonner-aw23,
  fear-of-god-aw23, chloe-aw24, tom-ford-aw25, ralph-lauren-aw18). Bode,
  Kenzo and Wales Bonner publish no sales, and the text says so. 140 shows on
  the new format.
- 2026-12-26: round 23, eight new shows written in this format from the
  start (ninomiya-aw18, rabanne-ss20, karan-aw14, acne-aw15, wang-aw14,
  altuzarra-ss14, sui-ss94, balmain-ss22). No sales were found for the Anna
  Sui season, and none for Acne menswear alone. 148 shows on the new format.
- 2026-12-26: round 24, eight new shows written in this format from the
  start (missoni-aw17, herrera-aw18, courreges-ss23, zegna-ss20,
  max-mara-aw17, ferragamo-ss23, trussardi-aw22, mccartney-ss22). No sales
  could be read for Courrèges, and none of the eight has figures for the
  one collection. 156 shows on the new format.
- 2026-12-26: round 25, eight new shows written in this format from the
  start (ysl-aw65, mcqueen-aw06, vuitton-ss19, guo-pei-aw19, ize-aw20,
  margiela-ss24, chanel-ss26, dior-ss26). No sales could be read for Yves
  Saint Laurent or Guo Pei, and none of the eight has figures for the one
  collection. 164 shows on the new format.
- 2026-12-27: round 26, eight new shows written in this format from the
  start (gaultier-ss20, chanel-aw19, magugu-aw20, pyer-moss-aw21,
  balenciaga-aw22, anrealage-aw23, simons-ss23, dior-aw23). Only Chanel and
  Kering published figures that we could use, and none of the eight has
  figures for the one collection. 172 shows on the new format.
- 2026-12-27: round 27, eight new shows written in this format from the
  start (dior-aw00, undercover-ss24, moschino-ss21, schiaparelli-ss23,
  marc-jacobs-ss17, mishra-ss20, balenciaga-aw21, gucci-ss20). None of the
  eight has figures for the one collection, so each case uses the figures of
  the house or its owner where a source gives them. 180 shows on the new
  format.
- 2026-12-27: round 28, eight new shows written in this format from the
  start (valentino-ss16, celine-ss19, burberry-aw19, koizumi-aw19,
  garcons-homme-aw20, rogers-ss20, anderson-ss21, lagos-aw25). Where no
  figures exist for a label the text says so. 188 shows on the new format.
- 2026-12-27: round 29, ten new shows written in this format from the
  start (saint-laurent-ss13, owens-aw15, oscar-aw17, kostadinov-ss19,
  loverboy-aw19, kors-aw21, bottega-aw22, mdingi-ss23, etro-ss23,
  luar-aw23). Where no figures exist for a label the text says so. 198
  shows on the new format.
- 2026-12-27: round 30, ten new shows written in this format from the
  start (findikoglu-aw23, wun-ss24, gupta-ss24, collina-strada-aw24,
  fang-aw24, valentino-ss25, lantink-aw25, balenciaga-ss26, loewe-ss26,
  wooyoungmi-aw23). Where no figures exist for a label the text says so.
  208 shows on the new format.
- 2026-12-28: round 31, ten new shows written in this format from the
  start (cavalli-ss25, tods-aw24, ganni-ss25, khaite-aw23, toga-ss16,
  roksanda-ss20, carzana-aw25, zinko-ss24, yuhan-wang-aw20,
  barragan-ss23). Where no figures exist for a label the text says so.
  218 shows on the new format.
- 2026-12-28: round 32, ten new shows written in this format from the
  start (prada-ss08, margiela-ss09, lourenco-aw10, alaia-ss22,
  balenciaga-ss22, popova-ss24, byre-aw23, piana-aw24, cucinelli-ss26,
  vuitton-ss24). Where no figures exist for a label the text says so.
  228 shows on the new format.
- 2026-12-28: round 33, ten new shows written in this format from the
  start (moschino-ss91, alaia-ss91, chanel-aw91, mugler-ss92,
  versace-aw92, margiela-ss97, mcqueen-ss97, treacy-aw97, vuitton-aw98,
  simons-ss98). Where no figures exist for a label the text says so.
  238 shows on the new format.
- 2026-12-28: round 34, ten new shows written in this format from the
  start (mizrahi-aw94, oldham-ss95, sitbon-aw97, mcqueen-aw96, lang-aw94,
  marni-ss99, garcons-aw95, givenchy-aw95, dolce-gabbana-ss13,
  yeezy-ss17). Where no figures exist for a label the text says so.
  248 shows on the new format.
- 2026-12-28: round 35, one new show written in this format from the
  start (dior-couture-aw00). 249 shows on the new format.
- 2027-01-01: round 36, first half, nine new shows written in this format
  from the start (mcqueen-ss05, mcqueen-aw09, garcons-aw12, browne-ss18,
  westwood-ss13, rykiel-ss09, givenchy-ss22, adrover-aw01,
  vuitton-mens-aw21). 258 shows on the new format.
- 2027-01-01: round 36, second half, ten new shows written in this format
  from the start (hood-by-air-ss17, imitation-of-christ-ss01,
  dior-couture-ss98, dior-couture-ss03, telfar-ss20, collina-strada-ss20,
  serre-aw19, van-beirendonck-aw14, eckhaus-latta-ss18, mcqueen-aw98).
  268 shows on the new format.
- 2027-01-01: round 37, ten new shows written in this format from the start
  (ayissi-ss20, valentino-couture-ss19, anderson-aw13, vetements-ss20,
  hearst-ss20, gucci-ss23, velez-ss24, wales-bonner-ss17, avavav-aw24,
  batsheva-aw24). 278 shows on the new format.
- 2027-01-01: round 38, ten new shows written in this format from the start
  (gucci-aw04, saint-laurent-couture-ss02, vuitton-ss14, comme-aw05,
  viktor-rolf-couture-aw15, ashish-ss17, williams-ss20, botter-aw20,
  stella-jean-ss16, who-decides-war-ss23). 288 shows on the new format.
- 2027-01-02: round 39, thirteen new shows written in this format from the
  start (watanabe-aw00, dior-couture-ss07, rodarte-ss10, arora-ss12,
  siriano-ss17, gurung-aw17, gypsy-sport-ss18, versace-ss18, dior-homme-ss19,
  van-herpen-couture-ss20, doublet-aw20, vaquera-aw22, sunnei-aw23). 301
  shows on the new format.
- 2027-01-02: round 40, two new shows written in this format from the start
  (dior-homme-aw05, filipinxt-aw25).
