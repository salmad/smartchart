# Diagrams: the four target examples

Drawn in the design conversation (2026-12-03) and accepted by the owner as the quality bar for
`2026-12-03-diagrams-design.md`. They were drawn in claude.ai's widget style, so the classes are that system's
(`c-gray`, `c-blue`, `c-teal`, `box`, `th`, `ts`, `arr`), not Occam's. The builder maps them to Occam's vocabulary
(`group`, `box`, `tone-*`, `title`, `line`, `link`, `label`, `op`, `legend`) and redraws them at slide frame sizes
for the starters. The geometry, spacing and routing are the bar; the colours and sizes are not.

Known flaw kept on purpose: in example 4 the dashed feedback link crosses the group's frame. Check 3 should catch it.

## 1. Layered architecture (groups, 2×2 grids, a labelled link, a two-way link, a legend)

```svg
<svg width="100%" viewBox="0 0 680 630" role="img">
<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g class="c-gray"><rect x="40" y="20" width="600" height="236" rx="12" stroke-width="0.5"/><text class="th" x="56" y="42" dominant-baseline="central">Credit decisioning and origination</text></g>
<rect class="box" x="56" y="60" width="276" height="52" rx="6" stroke-width="0.5"/><text class="th" x="72" y="78" dominant-baseline="central">Underwriting</text><text class="ts" x="72" y="97" dominant-baseline="central">Affordability and risk</text>
<rect class="box" x="348" y="60" width="276" height="52" rx="6" stroke-width="0.5"/><text class="th" x="364" y="78" dominant-baseline="central">Decisioning</text><text class="ts" x="364" y="97" dominant-baseline="central">Eligibility, approve, refer</text>
<rect class="box" x="56" y="124" width="276" height="52" rx="6" stroke-width="0.5"/><text class="th" x="72" y="142" dominant-baseline="central">Pricing</text><text class="ts" x="72" y="161" dominant-baseline="central">PD, risk bands, margins</text>
<rect class="box" x="348" y="124" width="276" height="52" rx="6" stroke-width="0.5"/><text class="th" x="364" y="142" dominant-baseline="central">Product selection</text><text class="ts" x="364" y="161" dominant-baseline="central">Products, limits, terms</text>
<rect class="box" x="56" y="188" width="568" height="52" rx="6" stroke-width="0.5"/><text class="th" x="340" y="206" text-anchor="middle" dominant-baseline="central">Existing workflow and rule engine</text><text class="ts" x="340" y="225" text-anchor="middle" dominant-baseline="central">Orchestrates the decision, sets proposed terms</text>
<line x1="340" y1="256" x2="340" y2="298" class="arr" marker-end="url(#arrow)"/>
<text class="ts" x="352" y="277" dominant-baseline="central">Proposed credit terms</text>
<g class="c-blue"><rect x="40" y="300" width="600" height="172" rx="12" stroke-width="0.5"/><text class="th" x="56" y="322" dominant-baseline="central">Credit management system</text></g>
<rect class="box" x="56" y="340" width="276" height="52" rx="6" stroke-width="0.5"/><text class="th" x="72" y="358" dominant-baseline="central">Offer calculation</text><text class="ts" x="72" y="377" dominant-baseline="central">Validate terms, illustrations</text>
<rect class="box" x="348" y="340" width="276" height="52" rx="6" stroke-width="0.5"/><text class="th" x="364" y="358" dominant-baseline="central">Contractual establishment</text><text class="ts" x="364" y="377" dominant-baseline="central">Pin terms and evidence</text>
<rect class="box" x="56" y="404" width="276" height="52" rx="6" stroke-width="0.5"/><text class="th" x="72" y="422" dominant-baseline="central">Credit execution</text><text class="ts" x="72" y="441" dominant-baseline="central">Facilities, drawdowns, limits</text>
<rect class="box" x="348" y="404" width="276" height="52" rx="6" stroke-width="0.5"/><text class="th" x="364" y="422" dominant-baseline="central">Credit servicing</text><text class="ts" x="364" y="441" dominant-baseline="central">Interest, repayments, settlement</text>
<line x1="340" y1="474" x2="340" y2="510" class="arr" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
<g class="c-teal"><rect x="40" y="512" width="600" height="60" rx="12" stroke-width="0.5"/><text class="th" x="340" y="533" text-anchor="middle" dominant-baseline="central">Generic ledger core</text><text class="ts" x="340" y="553" text-anchor="middle" dominant-baseline="central">Journals, balances, reservations</text></g>
<rect class="c-gray" x="40" y="596" width="12" height="12" rx="3" stroke-width="0.5"/><text class="ts" x="60" y="602" dominant-baseline="central">Existing</text>
<rect class="c-blue" x="140" y="596" width="12" height="12" rx="3" stroke-width="0.5"/><text class="ts" x="160" y="602" dominant-baseline="central">New build</text>
<rect class="c-teal" x="250" y="596" width="12" height="12" rx="3" stroke-width="0.5"/><text class="ts" x="270" y="602" dominant-baseline="central">Shared platform</text>
</svg>
```

## 2. Workflow in lanes (one row per owner, right-angled links, a labelled link, a legend)

```svg
<svg width="100%" viewBox="0 0 680 310" role="img">
<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<line x1="40" y1="100" x2="640" y2="100" stroke="var(--b)" stroke-width="0.5"/>
<line x1="40" y1="180" x2="640" y2="180" stroke="var(--b)" stroke-width="0.5"/>
<line x1="40" y1="260" x2="640" y2="260" stroke="var(--b)" stroke-width="0.5"/>
<text class="ts" x="44" y="60" dominant-baseline="central">Customer</text>
<text class="ts" x="44" y="140" dominant-baseline="central">Bank officer</text>
<text class="ts" x="44" y="220" dominant-baseline="central">Credit system</text>
<rect class="box" x="150" y="38" width="104" height="44" rx="6" stroke-width="0.5"/><text class="th" x="202" y="60" text-anchor="middle" dominant-baseline="central">Applies</text>
<rect class="box" x="272" y="118" width="104" height="44" rx="6" stroke-width="0.5"/><text class="th" x="324" y="140" text-anchor="middle" dominant-baseline="central">Checks file</text>
<g class="c-blue"><rect x="394" y="198" width="104" height="44" rx="6" stroke-width="0.5"/><text class="th" x="446" y="220" text-anchor="middle" dominant-baseline="central">Decides</text></g>
<rect class="box" x="516" y="38" width="104" height="44" rx="6" stroke-width="0.5"/><text class="th" x="568" y="60" text-anchor="middle" dominant-baseline="central">Signs offer</text>
<rect class="box" x="516" y="198" width="104" height="44" rx="6" stroke-width="0.5"/><text class="th" x="568" y="220" text-anchor="middle" dominant-baseline="central">Books loan</text>
<path d="M202 82 L202 140 L270 140" fill="none" class="arr" marker-end="url(#arrow)"/>
<path d="M324 162 L324 220 L392 220" fill="none" class="arr" marker-end="url(#arrow)"/>
<path d="M446 198 L446 60 L514 60" fill="none" class="arr" marker-end="url(#arrow)"/>
<text class="ts" x="454" y="130" dominant-baseline="central">Offer</text>
<path d="M568 82 L568 196" fill="none" class="arr" marker-end="url(#arrow)"/>
<rect class="box" x="40" y="280" width="12" height="12" rx="3" stroke-width="0.5"/><text class="ts" x="60" y="286" dominant-baseline="central">Step</text>
<rect class="c-blue" x="120" y="280" width="12" height="12" rx="3" stroke-width="0.5"/><text class="ts" x="140" y="286" dominant-baseline="central">Automated decision</text>
</svg>
```

Note: lanes need a class the vocabulary does not have yet (the lane rules and lane names). The builder adds
`lane` (a hairline row with its name) to the vocabulary.

## 3. Driver tree (left to right, operators at branches, one focus leaf, an annotation)

```svg
<svg width="100%" viewBox="0 0 680 250" role="img">
<rect class="box" x="40" y="102" width="120" height="40" rx="6" stroke-width="0.5"/><text class="th" x="100" y="122" text-anchor="middle" dominant-baseline="central">Profit</text>
<rect class="box" x="220" y="46" width="120" height="40" rx="6" stroke-width="0.5"/><text class="th" x="280" y="66" text-anchor="middle" dominant-baseline="central">Revenue</text>
<rect class="box" x="220" y="158" width="120" height="40" rx="6" stroke-width="0.5"/><text class="th" x="280" y="178" text-anchor="middle" dominant-baseline="central">Costs</text>
<rect class="box" x="400" y="20" width="120" height="40" rx="6" stroke-width="0.5"/><text class="th" x="460" y="40" text-anchor="middle" dominant-baseline="central">Volume</text>
<g class="c-blue"><rect x="400" y="72" width="120" height="40" rx="6" stroke-width="0.5"/><text class="th" x="460" y="92" text-anchor="middle" dominant-baseline="central">Price</text></g>
<rect class="box" x="400" y="132" width="120" height="40" rx="6" stroke-width="0.5"/><text class="th" x="460" y="152" text-anchor="middle" dominant-baseline="central">Fixed</text>
<rect class="box" x="400" y="184" width="120" height="40" rx="6" stroke-width="0.5"/><text class="th" x="460" y="204" text-anchor="middle" dominant-baseline="central">Variable</text>
<path d="M160 122 L190 122 M190 66 L190 178 M190 66 L220 66 M190 178 L220 178" fill="none" stroke="var(--t)" stroke-width="1"/>
<path d="M340 66 L370 66 M370 40 L370 92 M370 40 L400 40 M370 92 L400 92" fill="none" stroke="var(--t)" stroke-width="1"/>
<path d="M340 178 L370 178 M370 152 L370 204 M370 152 L400 152 M370 204 L400 204" fill="none" stroke="var(--t)" stroke-width="1"/>
<text class="ts" x="198" y="122" dominant-baseline="central">−</text>
<text class="ts" x="378" y="66" dominant-baseline="central">×</text>
<text class="ts" x="378" y="178" dominant-baseline="central">+</text>
<text class="ts" x="536" y="92" dominant-baseline="central">+6% is the lever</text>
</svg>
```

## 4. Process inside a group (inputs from outside, an output, a dashed feedback link)

```svg
<svg width="100%" viewBox="0 0 680 230" role="img">
<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<rect class="box" x="40" y="40" width="130" height="40" rx="6" stroke-width="0.5"/><text class="th" x="105" y="60" text-anchor="middle" dominant-baseline="central">Bureau data</text>
<rect class="box" x="40" y="100" width="130" height="40" rx="6" stroke-width="0.5"/><text class="th" x="105" y="120" text-anchor="middle" dominant-baseline="central">Bank statements</text>
<g class="c-blue"><rect x="200" y="20" width="320" height="140" rx="12" stroke-width="0.5"/><text class="th" x="216" y="42" dominant-baseline="central">Underwriting engine</text></g>
<rect class="box" x="216" y="70" width="84" height="44" rx="6" stroke-width="0.5"/><text class="th" x="258" y="92" text-anchor="middle" dominant-baseline="central">Collect</text>
<rect class="box" x="318" y="70" width="84" height="44" rx="6" stroke-width="0.5"/><text class="th" x="360" y="92" text-anchor="middle" dominant-baseline="central">Score</text>
<rect class="box" x="420" y="70" width="84" height="44" rx="6" stroke-width="0.5"/><text class="th" x="462" y="92" text-anchor="middle" dominant-baseline="central">Price</text>
<line x1="300" y1="92" x2="316" y2="92" class="arr" marker-end="url(#arrow)"/>
<line x1="402" y1="92" x2="418" y2="92" class="arr" marker-end="url(#arrow)"/>
<line x1="170" y1="60" x2="198" y2="60" class="arr" marker-end="url(#arrow)"/>
<line x1="170" y1="120" x2="198" y2="120" class="arr" marker-end="url(#arrow)"/>
<g class="c-teal"><rect x="558" y="70" width="82" height="44" rx="6" stroke-width="0.5"/><text class="th" x="599" y="92" text-anchor="middle" dominant-baseline="central">Offer</text></g>
<line x1="520" y1="92" x2="556" y2="92" class="arr" marker-end="url(#arrow)"/>
<path d="M599 114 L599 190 L360 190 L360 116" fill="none" class="arr" stroke-dasharray="4 3" marker-end="url(#arrow)"/>
<text class="ts" x="480" y="206" text-anchor="middle" dominant-baseline="central">Outcomes recalibrate scores</text>
</svg>
```
