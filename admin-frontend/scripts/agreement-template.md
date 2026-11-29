The immutable source at scripts/templates/business-valuation-engagement-original.pdf is the supplied “Bison Valuation Conclusion Engagement Agreement 2.pdf”. The runtime template at public/agreements/business-valuation-engagement.pdf uses the first two source pages and moves the client and subject fields and signature line from page three onto page two below pricing. It replaces the nine Apple-logo list markers on the first page with standard bullets and adds the bid reference to the first-page header.

Transparent AcroForm fields sit over the pricing placeholders and populate the aligned client and subject sections. Field bounds are recorded in scripts/agreementFields.json. Long entered values shrink to fit their fields.

Regenerate with:

    node scripts/createAgreementTemplate.cjs scripts/templates/business-valuation-engagement-original.pdf scripts/agreementFields.json public/agreements/business-valuation-engagement.pdf

src/engagementAgreement.js maps bid values into these fields. Selected rush and consolidation charges use the bid's saved pricing values. Unfilled contact fields remain editable, and signature lines are blank. The template states a $100 PDF-only discount, and the confirmation dialog flags other entered discount amounts.

Completed PDFs are stored in IndexedDB in the browser that created the bid, keyed by reference number. Previously generated agreements retain their earlier layout; newly created agreements use the original PDF. Bid records store the agreement filename. Cross-device document access requires server storage.

M&E agreements use the supplied original at scripts/templates/machinery-equipment-engagement-original.pdf and runtime template public/agreements/machinery-equipment-engagement.pdf. The runtime template retains all three page boxes and updates the original content streams to separate the footer wordmark from the logo and expose the rule text clipped on page two. The supplied original ends mid-sentence in rule 14. The template masks placeholders and retains the inline fee and delivery underlines. Field bounds and masks are in scripts/machineryAgreementFields.json.

Regenerate with:

    node scripts/createAgreementTemplate.cjs scripts/templates/machinery-equipment-engagement-original.pdf scripts/machineryAgreementFields.json public/agreements/machinery-equipment-engagement.pdf

Machinery bids use their visible form values: property, full business location, contact information, client company, value type selections and date, bid amount, completion days, request date, reference number, and the Onsite/Desktop checkbox selection. The fixed intended-use wording and signature areas remain as provided. M&E now uses the same confirmation, local PDF storage, and download flow as BV.
