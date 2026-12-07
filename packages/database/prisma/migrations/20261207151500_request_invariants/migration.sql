-- A member can have at most one active request per listing.
CREATE UNIQUE INDEX "ItemRequest_one_active_per_member"
  ON "ItemRequest" ("listingId", "requesterId")
  WHERE "status" IN ('QUEUED', 'OFFERED', 'APPROVED');

-- Only one request can control an item at a time (offered or approved).
CREATE UNIQUE INDEX "ItemRequest_one_controlling_per_listing"
  ON "ItemRequest" ("listingId")
  WHERE "status" IN ('OFFERED', 'APPROVED');

-- Only one live exchange per listing.
CREATE UNIQUE INDEX "Exchange_one_live_per_listing"
  ON "Exchange" ("listingId")
  WHERE "status" IN ('AWAITING_HANDOVER', 'ON_LOAN', 'DISPUTED');

-- A payment can be recorded as paid only once per request.
CREATE UNIQUE INDEX "Payment_one_paid_per_request"
  ON "Payment" ("requestId")
  WHERE "status" = 'PAID';
