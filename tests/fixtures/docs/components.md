---
title: Components
subtitle: Sumsub, Paynetics and other coverage
theme: ink
---

Twelve five-column tables of marks with notes, labels with notes, short Yes/No columns and groups: the case for doc table widths and sticky edges.

```occam:table {#table-1}
{"caption":"Channels and external entry points","source":"Components diagram; vendor pages","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":["Customer web (PROPOSED)",{"value":"○","note":"Not the app"},{"value":"○","note":"White-label ruled out"},"Yes","—"]},
{"cells":[{"value":"Customer mobile (PROPOSED)","note":"React Native planned"},{"value":"○","note":"Not the app"},{"value":"○","note":"White-label ruled out"},"Yes","—"]},
{"cells":["Back office (CURRENT)","○","○","Yes","—"]},
{"cells":[{"value":"Issuer / processor (PROPOSED)","note":"Hierarchy; batch unconfirmed"},{"value":"○"},{"value":"●","note":"Credit BIN unconfirmed"},"No","Monavate: BIN + processing"],"focus":true}]}}
```

```occam:table {#table-4}
{"caption":"Journey, decisions and servicing","source":"Components diagram; vendor pages","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":[{"value":"UI Flows & onboarding (IN DEV)","note":"E-signature step (judgment)"},{"value":"◑","note":"KYC/KYB SDK, not journey"},"○","Yes","—"]},
{"cells":["Underwriting (IN DEV)",{"value":"○","note":"Evidence only, not decision"},{"value":"○","note":"Does not lend"},"Yes","—"]},
{"cells":[{"value":"Credit management (PROPOSED)","note":"Statements, repay, fees, limits"},"○",{"value":"○","note":"Does not lend"},"Yes","—"]},
{"cells":["Card services (PROPOSED)","○",{"value":"◑","note":"APIs; credit auth in-house"},"Yes","Monavate: card APIs"]}]}}
```

```occam:table {#table-5}
{"caption":"Shared evidence and operations","source":"Components diagram; vendor pages","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":["Identity, Access & CRM (CURRENT)",{"value":"◑","note":"KYC/KYB, not staff IAM"},{"value":"◑","note":"Optional KYB, not CRM"},"Yes","—"]},
{"cells":["Financial Analysis (IN DEV)","○","○","Yes","—"]},
{"cells":["Monitoring & System Flows (IN DEV)",{"value":"◑","note":"Ongoing AML, not credit"},"○","Yes","—"]},
{"cells":[{"value":"Integration executor (CURRENT)","note":"Bureau data used by Rule Flows"},"○","○","Yes","—"]},
{"cells":[{"value":"Fincrime (PROPOSED)","note":"Liveness, NFC, PoA, reuse, case"},{"value":"●","note":"KYC/KYB/AML/TM; sanctions, mule"},{"value":"◑","note":"Optional KYB; or Sumsub"},"Undefined","Monavate: KYB stays Sumsub"],"focus":true}]}}
```

```occam:table {#table-6}
{"caption":"Add-ons","source":"Components diagram; vendor pages","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":["Cashback and Rewards (PROPOSED)","○","○","Undefined","—"]},
{"cells":["Bill Management (PROPOSED)","○","○","Yes","Monavate: not bill-pay (Fern)"]},
{"cells":["ERP / Accounting (PROPOSED)","○","○","Yes","Xero, Sage 50, Sage bk"]},
{"cells":["FX Interop / implementation (PROPOSED)","○",{"value":"○","note":"Unconfirmed"},"Undefined","Unconfirmed"]},
{"cells":[{"value":"Direct Debit and VRP (PROPOSED)","note":"incl. DD mandates, not QES"},"○",{"value":"○","note":"Roadmap, no date"},"Undefined","Monavate DD unconfirmed"]}]}}
```

```occam:table {#table-3}
{"caption":"Off-canvas components in the same file","source":"Components diagram; vendor pages","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":["LLM Gateway (IN DEV)","○","○","Yes","OpenAI and Vertex"]},
{"cells":["Additional External Providers (PROPOSED)",{"value":"○","note":"Unconfirmed"},{"value":"○","note":"Unconfirmed"},"Undefined","Unconfirmed placeholder"]},
{"cells":["OB Linking (PROPOSED)","○","○","Yes","OB provider (unnamed)"]},
{"cells":["PD Modelling and hosting (PROPOSED)","○","○","Yes","—"]},
{"cells":[{"value":"Provisioning (PROPOSED)","note":"IFRS 9 ECL and write-offs"},"○","○","Yes","—"]},
{"cells":["Collections (PROPOSED)","○",{"value":"○","note":"Does not collect"},"Yes","—"]}]}}
```

```occam:table {#table-7}
{"caption":"Added in December","source":"Components diagram; vendor pages","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":[{"value":"Card order and physical production","note":"incl. card art; contactless/chip"},"○",{"value":"●","note":"Virtual and physical cards"},"No","Monavate: Idemia (Fern)"]},
{"cells":[{"value":"Payment rails (pay / receive)","note":"incl. IBAN-linked cards"},"○",{"value":"●","note":"FPS, SEPA, Instant; CHAPS"},"No","Site: FPS/SEPA; Fern: spend only"]},
{"cells":[{"value":"Regulatory reporting","note":"Bureau reporting is one method"},{"value":"◑","note":"AML/FIU export only"},{"value":"◑","note":"Scheme/BIN reporting"},"Yes","Monavate: scheme reporting"]},
{"cells":[{"value":"Notifications / comms","note":"incl. transaction push (judg.)"},"○",{"value":"○","note":"Webhooks, not end-user comms"},"Yes","Monavate: webhooks only"]}]}}
```

```occam:table {#table-10}
{"caption":"Core card: issuance and lifecycle","source":"Vendor pages; public docs","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":["Issuance"],"style":"group"},
{"cells":["Virtual card issuing","○",{"value":"●","note":"Virtual and digitised"},"No","Monavate: virtual cards"]},
{"cells":[{"value":"Card activation","note":"UX in Card services (judgment)"},"○",{"value":"●","note":"Terms and fee config"},"No","Monavate unconfirmed"]},
{"cells":["Card lifecycle"],"style":"group"},
{"cells":[{"value":"PIN set/reveal/change","note":"UX in Card services (judgment)"},"○",{"value":"●","note":"FAQ: ATM PIN change; some reveal"},"No","Monavate unconfirmed"]},
{"cells":[{"value":"Freeze/unfreeze","note":"UX in Card services (judgment)"},"○",{"value":"●","note":"FAQ and T&Cs; API unconfirmed"},"No","Monavate unconfirmed"]},
{"cells":[{"value":"Spend controls and limits","note":"Vendor enforces (judgment)"},"○",{"value":"●","note":"Limits, controls, hierarchy"},"Yes","Monavate ● MCC/geo/velocity/time"],"focus":true},
{"cells":["Expiry and reissue","○",{"value":"●","note":"Cardholder terms"},"No","Monavate unconfirmed"]},
{"cells":["24/7 emergency card support","○",{"value":"○","note":"Support exists; 24/7 unconfirmed"},"Undefined","Monavate unconfirmed"]}]}}
```

```occam:table {#table-11}
{"caption":"Core card: auth, wallets and data","source":"Vendor pages; public docs","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":[{"value":"Tokenisation / Apple Pay and Google Pay","note":"incl. scheme/network tokens"},"○",{"value":"●","note":"Apple Pay; Google Pay split"},"No","Monavate: Apple and Google Pay"]},
{"cells":["Auth, settlement"],"style":"group"},
{"cells":["Real-time authorisation decisioning","○",{"value":"◑","note":"Thredd; credit decision in-house"},"Yes","Monavate ●; credit FB (judgment)"],"focus":true},
{"cells":[{"value":"Pre-auth and incremental auth","note":"Facilities may hold (judgment)"},"○",{"value":"◑","note":"Acquiring docs; issuing unconf."},"No","Monavate unconfirmed"]},
{"cells":[{"value":"Refunds and reversals","note":"Ledger posts (judgment)"},"○",{"value":"○","note":"Named API unconfirmed"},"No","Monavate unconfirmed"]},
{"cells":["Clearing and settlement","○",{"value":"●","note":"BIN page: clearing, settlement"},"No","Monavate ●; recon in Ledger"]},
{"cells":[{"value":"Multi-currency / FX on the card","note":"Card FX, not the IBAN conflict"},"○",{"value":"●","note":"Multi-currency; ATM/POS FX"},"Undefined","Monavate: GBP EUR USD CHF CAD"]},
{"cells":["Data and security"],"style":"group"},
{"cells":["Transaction feed and enrichment","○",{"value":"◑","note":"Webhooks; enrichment unconfirmed"},"Yes","Monavate: webhooks; enrich open"]},
{"cells":["PCI card-display SDK","○",{"value":"●","note":"Use their PCI SDK"},"No","Monavate unconfirmed"]},
{"cells":[{"value":"Additional / employee / single-use cards","note":"Vendor issues PANs (judgment)"},"○",{"value":"●","note":"Single-use yes; employee unconf."},"Yes","Monavate unconfirmed"]}]}}
```

```occam:table {#table-9}
{"caption":"Advanced card","source":"Vendor pages; public docs","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":["Merchant acquiring","○",{"value":"●","note":"Acquiring API"},"No","Hosted payments unconfirmed"]},
{"cells":["Stablecoin settlement","○",{"value":"○","note":"None found"},"No","USDC/EURC marketing; Fern oral"]}]}}
```

```occam:table {#table-12}
{"caption":"Platform and security","source":"Vendor pages","footnote":"○ no · ◑ partial · ● covers.","table":{"columns":[{"label":"Component"},{"label":"Sumsub"},{"label":"Paynetics"},{"label":"In-house"},{"label":"Other"}],"rows":[
{"cells":[{"value":"E-signature / document signing","note":"QES need is for counsel (judg.)"},{"value":"●","note":"QES via a QTSP; UK in docs"},{"value":"○","note":"None found"},"Undefined","DocuSign/Yousign; Monavate none"],"focus":true},
{"cells":["Device intelligence",{"value":"●","note":"Device fingerprinting / intel"},{"value":"○","note":"None found as a product"},"Undefined","—"]}]}}
```
