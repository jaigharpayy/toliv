const expectedDb = process.env.OWNER_ENQUIRY_EXPECTED_DB;
const collectionName = "owner_enquiries";

if (!expectedDb) throw new Error("ABORT: OWNER_ENQUIRY_EXPECTED_DB is required");
if (db.getName() !== expectedDb) {
  throw new Error(`ABORT: expected ${expectedDb}, connected to ${db.getName()}`);
}

const required = [
  { name: "OwnerEnquiry_submissionKey_key", key: { submissionKey: 1 }, unique: true },
  { name: "OwnerEnquiry_status_idx", key: { status: 1 }, unique: false },
  { name: "OwnerEnquiry_createdAt_idx", key: { createdAt: 1 }, unique: false },
  { name: "OwnerEnquiry_locality_idx", key: { locality: 1 }, unique: false },
];

function sameKey(a, b) {
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  return ak.length === bk.length && ak.every((key, i) => key === bk[i] && a[key] === b[key]);
}

function compatible(actual, wanted) {
  return (
    sameKey(actual.key, wanted.key) &&
    Boolean(actual.unique) === wanted.unique &&
    actual.sparse !== true &&
    actual.partialFilterExpression === undefined
  );
}

const collectionExists = db.getCollectionNames().includes(collectionName);
let collection;
let indexes = [];

if (collectionExists) {
  const info = db.getCollectionInfos({ name: collectionName })[0];
  if (!info || info.type !== "collection") {
    throw new Error(`ABORT: ${collectionName} is not a normal collection`);
  }

  collection = db.getCollection(collectionName);
  indexes = collection.getIndexes();

  // Complete preflight: all conflicts are rejected before any createIndex call.
  for (const wanted of required) {
    const named = indexes.find((index) => index.name === wanted.name);
    if (named && !compatible(named, wanted)) {
      throw new Error(`ABORT: incompatible existing index ${wanted.name}`);
    }

    const matchingIndex = indexes.find((index) => sameKey(index.key, wanted.key));
    if (matchingIndex && matchingIndex.name !== wanted.name) {
      throw new Error(
        `ABORT: required key pattern already exists under unexpected name ${matchingIndex.name}`,
      );
    }
  }
} else {
  collection = null;
}

// No writes occur before all existing-index checks above complete.
if (!collectionExists) {
  db.createCollection(collectionName);
  collection = db.getCollection(collectionName);
  indexes = collection.getIndexes();
}

for (const wanted of required) {
  const existing = indexes.find((index) => index.name === wanted.name);
  if (existing) {
    print(`Compatible index exists: ${wanted.name}`);
    continue;
  }

  collection.createIndex(wanted.key, {
    name: wanted.name,
    ...(wanted.unique ? { unique: true } : {}),
  });
  print(`Created index: ${wanted.name}`);
}

print(`Deployment complete for ${db.getName()}.${collectionName}`);
