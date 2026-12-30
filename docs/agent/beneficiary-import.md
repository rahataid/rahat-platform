# Beneficiary imports and `extras`

## Where `extras` comes from

| Route | Mapping |
|---|---|
| Excel / JSON upload (`POST /beneficiaries/upload`, `groups/:uuid/upload`) | `apps/rahat/src/utils/sanitize-data.ts: mapUploadedBeneficiaryRow` — known columns become fields; every other column goes into `extras` under its snake_case name |
| Queued upload (`POST /beneficiaries/upload-queue`) | `apps/rahat/src/beneficiary/beneficiary.controller.ts` — a fixed set of `extras` keys; other columns are dropped |
| Community Tool (`POST /beneficiaries/import-tools`) | `apps/beneficiary/src/beneficiary/beneficiary.service.ts: importBeneficiariesFromTool` — `extras` passed through to the temporary records |

Group sync sends `extras` on to the project service, which keeps its own copy. Sync the group again after changing a beneficiary.

## Family size

The one key is `extras.family_size`, here and in the project services. The rule is `withFamilySize` in `libs/sdk/src/utils/family-size.ts`; rahat-project-aa keeps a copy in `apps/aa/src/utils/family-size.ts`, so add any new name to both.

- **Accepted names** (case, spaces and punctuation ignored; first usable one wins): `family_size`, `total_number_of_family_members`, `number_of_family_members`, `total_family_members`, `no_of_family_members`, `family_members_size`, `family_members`, `household_size`.
- **Value:** a whole number above 0 is stored as `family_size`, replacing the other names that hold one. Anything else stays as it came, except on the queued upload, which drops it.
- **Writes covered:** the three routes above, manual create and edit, bulk create, adding to a group, and promotion of temporary records.
- **Existing records:** not migrated. `calculateTotalFamilyMembers` reads `family_size`, `total_number_of_family_members` and `number_of_family_members`. A record updated from an upload keeps its older key beside the new `family_size`, which readers prefer.
