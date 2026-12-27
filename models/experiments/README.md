# Lightweight class recheck

The shipped detector stays under [pet-head](../pet-head/NOTICE.txt). This directory is excluded from the release. The experiment reuses the same CPU weights on up to two slightly wider views of a proposed face. No new training photos or model artifacts are distributed here.

The first comparison uses the known 76-image regression set. Before seeing any independent prediction, fix the [parameters](field-v1.json), select and verify the test input hashes and annotate the head boxes. Keep the original detector position unchanged. For an uncertain class, allow a stronger crop vote on the same region. Never use a crop to pick a different animal. Do not silently accept a weak result or rewrite face pixels.

Promotion requires at least two net additional correct species decisions in the independent single-subject subset, improved macro F1, no class recall drop greater than two percentage points, no reduction in coverage, no additional false acceptances on negative images and no increase in median inference time beyond 80 ms. Include all classification mistakes, unavailable outputs and generic bodies. Independently review low-confidence cases and any new errors. Preserve the original policy if any gate fails.
