/*
 * TOLIV Phase 3/4 Atlas preparation.
 *
 * Dry-run by default. Apply only with APPLY=1 after reviewing the report.
 * The production guard accepts only database `toliv`; TEST_MODE=1 accepts the
 * isolated local database `toliv_setup_test` for rehearsal.
 * This script never inserts, updates, deletes, or drops data.
 */
(function () {
  const dbName = db.getName();
  const testMode = typeof TEST_MODE !== "undefined" && TEST_MODE === "1";
  const expected = testMode ? "toliv_setup_test" : "toliv";
  if (dbName !== expected) throw new Error(`Refusing database ${dbName}; expected ${expected}`);
  const apply = typeof APPLY !== "undefined" && APPLY === "1";

  const requiredCollections = ["quotes", "bookings", "invoices", "ledger_entries"];
  const existingCollections = db.getCollectionNames();
  const preserved = ["users", "properties", "amenities", "units", "unit_blocks", "enquiries", "property_amenities", "_prisma_migrations"];
  let blockers = 0;
  const expectedIndexes = {
    quotes: [
      ["Quote_number_key", { number: 1 }, { unique: true }],
      ["Quote_enquiryId_idx", { enquiryId: 1 }, {}],
      ["Quote_customerId_status_idx", { customerId: 1, status: 1 }, {}],
      ["Quote_propertyId_status_idx", { propertyId: 1, status: 1 }, {}],
      ["Quote_status_validUntil_idx", { status: 1, validUntil: 1 }, {}],
    ],
    bookings: [
      ["Booking_number_key", { number: 1 }, { unique: true }],
      ["Booking_quoteId_key", { quoteId: 1 }, { unique: true }],
      ["Booking_propertyId_status_idx", { propertyId: 1, status: 1 }, {}],
      ["Booking_unitId_checkIn_checkOut_idx", { unitId: 1, checkIn: 1, checkOut: 1 }, {}],
      ["Booking_customerId_status_idx", { customerId: 1, status: 1 }, {}],
      ["Booking_enquiryId_idx", { enquiryId: 1 }, {}],
    ],
    invoices: [
      ["Invoice_number_key", { number: 1 }, { unique: true }],
      ["Invoice_bookingId_idx", { bookingId: 1 }, {}],
      ["Invoice_customerId_status_idx", { customerId: 1, status: 1 }, {}],
      ["Invoice_propertyId_status_idx", { propertyId: 1, status: 1 }, {}],
    ],
    ledger_entries: [
      ["LedgerEntry_invoiceId_idx", { invoiceId: 1 }, {}],
      ["LedgerEntry_bookingId_idx", { bookingId: 1 }, {}],
      ["LedgerEntry_idempotencyKey_partial_unique", { idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }],
    ],
    enquiries: [
      ["Enquiry_submissionKey_partial_unique", { submissionKey: 1 }, { unique: true, partialFilterExpression: { submissionKey: { $type: "string" } } }],
    ],
    units: [
      ["Unit_propertyId_name_key", { propertyId: 1, name: 1 }, { unique: true }],
    ],
  };

  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function indexes(name) { return db.getCollection(name).getIndexes(); }
  function reportIndexes(name, wanted) {
    if (!existingCollections.includes(name)) { print(requiredCollections.includes(name) ? `CREATE COLLECTION: ${name}` : `SKIP ${name}: collection must already exist; no collection will be created`); return; }
    const current = indexes(name);
    for (const [indexName, key, options] of wanted) {
      const exact = current.find((i) => same(i.key, key) && !!i.unique === !!options.unique && same(i.partialFilterExpression || null, options.partialFilterExpression || null));
      const sameKey = current.filter((i) => same(i.key, key));
      if (exact) print(`OK ${name}.${exact.name} -> ${indexName}`);
      else if (sameKey.length) { blockers++; print(`CONFLICT ${name}.${indexName}: existing ${sameKey.map((i) => i.name).join(", ")}; manual review required`); }
      else print(`ADD ${name}.${indexName}`);
    }
  }
  function duplicateReport(collection, field, filter) {
    if (!existingCollections.includes(collection)) return;
    const rows = db.getCollection(collection).aggregate([
      { $match: filter || { [field]: { $exists: true } } },
      { $group: { _id: `$${field}`, count: { $sum: 1 }, ids: { $push: "$_id" } } },
      { $match: { count: { $gt: 1 } } },
      { $limit: 20 },
    ]).toArray();
    if (rows.length) { blockers++; print(`DUPLICATES ${collection}.${field}: ${JSON.stringify(rows)}`); }
    else print(`OK no duplicate ${collection}.${field}`);
  }

  print(`Verified database: ${dbName}`);
  print(`Mode: ${apply ? "APPLY INDEXES / CREATE ONLY FOUR COLLECTIONS" : "DRY RUN"}`);
  print(`Existing collections: ${JSON.stringify(existingCollections)}`);
  print(`Preservation check: ${JSON.stringify(preserved.map((x) => [x, existingCollections.includes(x)]))}`);
  const counts = { users: db.users.countDocuments({}), properties: db.properties.countDocuments({}), amenities: db.amenities.countDocuments({}) };
  print(`Existing counts: users=${counts.users}, properties=${counts.properties}, amenities=${counts.amenities}`);
  if (!testMode && (counts.users !== 1 || counts.properties !== 12 || counts.amenities !== 17)) { blockers++; print("BLOCKER preservation counts differ from approved Atlas baseline (1 Admin, 12 properties, 17 amenities)"); }
  duplicateReport("quotes", "number");
  duplicateReport("bookings", "number");
  duplicateReport("bookings", "quoteId");
  duplicateReport("invoices", "number");
  duplicateReport("enquiries", "submissionKey", { submissionKey: { $type: "string" } });
  duplicateReport("ledger_entries", "idempotencyKey", { idempotencyKey: { $type: "string" } });
  if (existingCollections.includes("units")) {
    const duplicates = db.units.aggregate([
      { $group: { _id: { propertyId: "$propertyId", name: "$name" }, count: { $sum: 1 }, ids: { $push: "$_id" } } },
      { $match: { count: { $gt: 1 } } },
      { $limit: 20 },
    ]).toArray();
    if (duplicates.length) { blockers++; print(`DUPLICATES units.propertyId+name: ${JSON.stringify(duplicates)}`); }
    else print("OK no duplicate units.propertyId+name");
  }
  if (existingCollections.includes("properties")) {
    const orphans = db.properties.aggregate([{ $match: { ownerId: { $type: "objectId" } } }, { $lookup: { from: "users", localField: "ownerId", foreignField: "_id", as: "owner" } }, { $match: { owner: { $size: 0 } } }, { $limit: 20 }]).toArray();
    if (orphans.length) { blockers++; print(`ORPHANED property.ownerId: ${JSON.stringify(orphans.map((x) => x._id))}`); } else print("OK no orphaned property.ownerId references");
  }
  for (const name of ["quotes", "bookings", "invoices", "ledger_entries", "enquiries", "units"]) reportIndexes(name, expectedIndexes[name]);

  if (apply && blockers) throw new Error(`Refusing APPLY: ${blockers} blocker(s) require manual review`);
  if (apply) {
    for (const name of requiredCollections) if (!existingCollections.includes(name)) db.createCollection(name);
    for (const [collection, wanted] of Object.entries(expectedIndexes)) {
      if (!requiredCollections.includes(collection) && !existingCollections.includes(collection)) continue;
      for (const [name, key, options] of wanted) {
        const current = indexes(collection);
        if (!current.some((i) => same(i.key, key) && !!i.unique === !!options.unique && same(i.partialFilterExpression || null, options.partialFilterExpression || null))) {
          db.getCollection(collection).createIndex(key, Object.assign({ name }, options));
        }
      }
    }
    print("APPLIED: index creation only; no documents were inserted, updated, or deleted.");
  }
})();
