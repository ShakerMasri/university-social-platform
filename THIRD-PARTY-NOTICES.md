# Third-party notices and source references — scoped collection

Collected 2026-10-09 for the existing M1a dependencies. **This is a scoped collection, not a complete inventory or deployable compliance package.** The owner's revised M1a license acceptances and named exceptions are recorded in the [brief](docs/project-brief.md#current-owner-dependency-strategy); actual artifact compliance remains release-gated. It does not change the project's own license. The intended deliveries are a private source repository, a hosted website, and a future mobile app whose technology/distribution is undecided.

M1b adds a scoped dependency delta on the same date. `pg@8.23.1`, `@types/pg@8.23.1` and thirteen driver transitives use MIT/ISC; the pg-types/pgpass READMEs preserve their embedded MIT texts. Prisma CLI/client/adapter 7.10.0 are now selected for isolated local work under the owner's clarified current-risk/free-use standard, as assessed in the [brief](docs/project-brief.md#m1b-dependency-selection-review--2026-10-09). Another 128 authentic packaged/supplemental files preserve new Prisma/transitive notices, including elkjs EPL-2.0 and Studio's actual branding NOTICE. Exact registry gitHead references supply omitted Radix/postgres/remeda texts. `seq-queue` omits license metadata but includes an actual MIT text. `@prisma/dev@0.24.17`'s ISC declaration lacks an established original notice/source; resolve it before conveying a CLI/builder artifact containing that unused tooling. New advisories remain configuration-mitigated, not fixed. This delta does not clear the earlier M1a findings or final website/mobile artifacts.

The [collection manifest](docs/third-party-licenses/manifest.json) records exact package versions, original file paths, upstream URLs, lockfile archive integrity where available, and SHA-256/byte counts for each collected file. Texts retain their upstream content; the four explicitly marked newline conversions preserve identical text while recording source and stored hashes separately; the esrecurse notice is a verbatim source-header excerpt. Supplemental license texts do not manufacture missing component copyright notices. Local package files were copied from the already-installed, previously reviewed dependencies; their bytes were checked against those files, not independently against every registry archive. Only the two provenance archives below received a new archive-integrity check.

## Application and direct tooling

These licenses cover the named packages, not every component they bundle. Exact registry archive/source references are in the manifest. Existing production/build evidence is described in the [brief](docs/project-brief.md#production-dependency-suitability-and-release-requirements--2026-10-09); this task did not rebuild or alter packaging.

| Package/version | Role | Preserved upstream material |
| --- | --- | --- |
| Next 16.4.0 | Website server/framework; some framework code reaches browser bundles | [MIT](docs/third-party-licenses/next-16.4.0-license.md). Preserve applicable `dist/compiled` notices too; this collection does not cover that entire tree. |
| React 19.3.0 | Website rendering, including browser code | [MIT](docs/third-party-licenses/react-19.3.0-LICENSE) |
| React DOM 19.3.0 | Server/browser rendering | [MIT](docs/third-party-licenses/react-dom-19.3.0-LICENSE) |
| @eslint/js 10.0.1 | Lint tooling | [MIT](docs/third-party-licenses/eslint--js-10.0.1-LICENSE) |
| @next/eslint-plugin-next 16.4.0 | Lint tooling | Package omits LICENSE; declaration corroborated by the exact [Next release license](https://github.com/vercel/next.js/blob/v16.4.0/license.md), copied above. Not independent notice coverage for every plugin dependency. |
| @playwright/test 1.64.0 | Browser test tooling | [Apache-2.0](docs/third-party-licenses/playwright--test-1.64.0-LICENSE), [NOTICE](docs/third-party-licenses/playwright--test-1.64.0-NOTICE), and [playwright-core 1.64.0 NOTICE](docs/third-party-licenses/playwright-core-1.64.0-NOTICE). Chromium and all tool bundles are outside this scoped collection. |
| @types/node 24.19.1 | Development declarations | [MIT](docs/third-party-licenses/types--node-24.19.1-LICENSE) |
| @types/react 19.3.0 | Development declarations | [MIT](docs/third-party-licenses/types--react-19.3.0-LICENSE) |
| @types/react-dom 19.3.0 | Development declarations | [MIT](docs/third-party-licenses/types--react-dom-19.3.0-LICENSE) |
| ESLint 10.15.0 | Lint tooling | [MIT](docs/third-party-licenses/eslint-10.15.0-LICENSE) (updated 2026-11-29 from 10.12.0 for the minimatch advisory) |
| eslint-plugin-react-hooks 7.1.1 | Lint tooling | [MIT](docs/third-party-licenses/eslint-plugin-react-hooks-7.1.1-LICENSE) |
| TypeScript 6.0.3 | Compiler/typecheck tooling | [Apache-2.0](docs/third-party-licenses/typescript-6.0.3-LICENSE.txt) |
| typescript-eslint 8.73.0 | Lint tooling | [MIT](docs/third-party-licenses/typescript-eslint-8.73.0-LICENSE) (updated 2026-11-29 from 8.71.1 for the minimatch advisory) |
| Vitest 5.0.3 | Unit-test tooling | [Aggregate license/notices](docs/third-party-licenses/vitest-5.0.3-LICENSE.md) |

## Identified transitive and framework components

| Component/version | Verified material and source | Coverage still needed |
| --- | --- | --- |
| Sharp 0.35.5; @img/sharp-win32-x64 0.35.5 — Apache-2.0 wrapper; native LGPL-3.0-or-later | [Sharp Apache text](docs/third-party-licenses/sharp-0.35.5-LICENSE), [native package Apache text](docs/third-party-licenses/img--sharp-win32-x64-0.35.5-LICENSE), [native README/copyright/component terms](docs/third-party-licenses/img--sharp-win32-x64-0.35.5-README.md), [actual native versions](docs/third-party-licenses/img--sharp-win32-x64-0.35.5-versions.json). | Owner accepts unmodified dynamically used LGPL libraries with notices/source. Upstream [Sharp source](https://github.com/lovell/sharp/tree/v0.35.5) and [native build/source](https://github.com/lovell/sharp-libvips/tree/v1.3.4). Wrapper Apache text is insufficient for native libraries. Windows server trace includes Sharp/native `.node` but omits relevant notices and DLLs. Verify the final target's complete binary/notice/source set and LGPL obligations. |
| sharp-libvips build release 1.3.4 | Exact [upstream component notices](docs/third-party-licenses/sharp-libvips-1.3.4-THIRD-PARTY-NOTICES.md) and [versions](docs/third-party-licenses/sharp-libvips-1.3.4-versions.properties); [release source/build scripts](https://github.com/lovell/sharp-libvips/tree/v1.3.4). | Source archives, patches, build inputs and every library-specific copyright/license file are not assembled. `libnsgif` is named by upstream notices but lacks a version in the installed Windows version map: inclusion/version unknown. Other target packages are not covered by this Windows evidence. |
| lightningcss 1.33.0; lightningcss-win32-x64-msvc 1.33.0 | [MPL-2.0](docs/third-party-licenses/lightningcss-1.33.0-LICENSE), [binding license](docs/third-party-licenses/lightningcss-win32-x64-msvc-1.33.0-LICENSE); [exact npm source commit](https://github.com/parcel-bundler/lightningcss/tree/1d680fa14e9a089c92dc0929f869d6757ae91c30). | Build/test tooling, not identified in current runtime traces. Covered-source access/modifications and native dependency closure if a builder/binding ships. |
| Rust lightningcss 1.0.0-alpha.72; @next/swc-win32-x64-msvc 16.4.0 | [Next Cargo.lock](https://github.com/vercel/next.js/blob/v16.4.0/Cargo.lock), [exact crate metadata](https://crates.io/api/v1/crates/lightningcss/1.0.0-alpha.72), [crate source archive](https://crates.io/api/v1/crates/lightningcss/1.0.0-alpha.72/download). MPL-2.0 declaration previously verified; compiler package declares MIT. | Separate from npm Lightning CSS. Next Rust/native compiler's complete component/source/notice closure is not assembled; its MIT declaration does not license all its dependencies. Build-only exclusion needs final-artifact verification. |
| Bundled @vercel/og 1.0.1 in Next 16.4.0 | [Actual bundled MPL text](docs/third-party-licenses/next-16.4.0--og-1.0.1--LICENSE), [bundled Satori MPL text](docs/third-party-licenses/next-16.4.0--og-1.0.1--satori--LICENSE); exact published archive [license](docs/third-party-licenses/vercel--og-1.0.1-archive-LICENSE)/[README](docs/third-party-licenses/vercel--og-1.0.1-archive-README.md). | Matching preferred source/build and complete bundled/WASM notices remain unverified; see the focused attempt below. Satori version in the Next bundle is not established. Unused in this shell and absent from inspected traces; full Next installations still contain it. |
| Bundled Geist fonts; font release version unknown, Next 16.4.0 | [Authentic OFL-1.1 with Geist Project Authors' copyright](docs/third-party-licenses/Geist-OFL-1.1.txt), fetched from an immutable upstream commit recorded in the manifest. OG TTF identified by SHA-256 there. | Embedded TTF license was previously corroborated. No claim of matching font-source release/build; other bundled font versions remain unknown. Current production output has no font files. Verify exclusions or accompany each redistributed font with its applicable notice/text. |
| caniuse-lite 1.0.30001815 — CC-BY-4.0 | [CC-BY-4.0](docs/third-party-licenses/caniuse-lite-1.0.30001815-LICENSE); [upstream attribution guidance](https://github.com/browserslist/caniuse-lite#license); exact npm archive in manifest. **Compatibility data: [caniuse.com](https://caniuse.com)**, used via [caniuse-lite source](https://github.com/browserslist/caniuse-lite); [CC-BY-4.0 license](https://creativecommons.org/licenses/by/4.0/). Owner accepts with this attribution; no local dataset modifications. | Preserve attribution/license/source and identify changes if shared. No dataset identified in current browser output/traces; final/full-install packaging may include it. No local modifications made to the dependency by this task. |
| @humanfs/types 0.15.0; @humanfs/core 0.19.2 | [Packaged author/license README](docs/third-party-licenses/humanfs--types-0.15.0-README.md), [exact-release upstream README](docs/third-party-licenses/humanfs-types-0.15.0-upstream-README.md), [authentic core Apache-2.0 text](docs/third-party-licenses/humanfs--core-0.19.2-LICENSE). [Matching types source](https://github.com/humanwhocodes/humanfs/blob/85069f193cbacc371c3beb649ce746f8c5a493be/packages/types/src/hfs-types.ts); author Nicholas C. Zakas. | Supplemental Apache text and attribution are now available for tooling copies; types tarball still lacks LICENSE. No invented copyright year or claim of all source/NOTICE coverage. Retain applicable original source notices if distributing source. |
| client-only 0.0.1, including Next's copy | Exact npm archive provenance and file hashes in manifest. MIT metadata; no license/copyright file available. | Declared MIT; owner accepts absent published license text as a documented gap. Required by styled-jsx 5.1.6 through Next 16.4.0. Metadata points to the [React upstream repository](https://github.com/facebook/react); [Next copy](https://github.com/vercel/next.js/tree/v16.4.0/packages/next/src/compiled/client-only). Exact original source revision/copyright notice remains unestablished. Keep the marker; no license text invented. |
| minimatch 11.0.10 (updated 2026-12-06 from 11.0.9, GHSA-3924-r96c-gp9w; 2026-11-29 from 10.2.6) | [BlueOak-1.0.0](docs/third-party-licenses/minimatch-11.0.10-LICENSE.md); licence text identical to 11.0.9; exact npm source in manifest. | Lint tooling only (dev dependency). Preserve license text/link if tooling is shared; all associated transitives not inventoried here. |
| @isaacs/nonrecursive-glob-match 1.1.0 | [BlueOak-1.0.0](docs/third-party-licenses/isaacs--nonrecursive-glob-match-1.1.0-LICENSE.md); exact npm archive in manifest. Added 2026-11-29 as a dependency of minimatch 11. | Lint tooling only (dev dependency). The package metadata names no source repository; identity rests on the npm registry maintainer (isaacs, also minimatch's maintainer) and minimatch's dependency on it. |
| Rolldown 1.2.13 | [MIT](docs/third-party-licenses/rolldown-1.2.13-LICENSE), [Rollup/esbuild notices](docs/third-party-licenses/rolldown-1.2.13-THIRD-PARTY-LICENSE); [exact upstream release](https://github.com/rolldown/rolldown/tree/v1.2.13). | Native binding's declaration was previously reconciled with parent/upstream; complete native-input closure remains open if builder binaries are shared. |
| Vite 8.3.4, including bundled Chokidar 3.6.0/braces 3.0.3 | [Aggregate license/notices](docs/third-party-licenses/vite-8.3.4-LICENSE.md); exact Vite archive in manifest. | Keep aggregate notices with redistributed tooling; this is license evidence, not a fix for the separately recorded braces advisory. |
| esrecurse 4.3.0; imurmurhash 0.1.4; natural-compare 1.4.0 | [Verbatim BSD-2-Clause source notice](docs/third-party-licenses/esrecurse-4.3.0-source-license-header.txt), [imurmurhash README/MIT](docs/third-party-licenses/imurmurhash-0.1.4-README.md), [natural-compare author README](docs/third-party-licenses/natural-compare-1.4.0-README.md) and [author's actual MIT text](docs/third-party-licenses/natural-compare-author-MIT.txt). Exact packages/sources/hashes in manifest. | Preserve these embedded notices with shared tooling; no complete lint dependency inventory claimed. |

## Native version and notice mapping

Versions below come from the installed Windows native `versions.json` and agree with the copied sharp-libvips 1.3.4 `versions.properties`. Terms come from that release's authentic notices, not a guess from the wrapper license. The [tagged build repository](https://github.com/lovell/sharp-libvips/tree/v1.3.4), including its [build entry point](https://github.com/lovell/sharp-libvips/blob/v1.3.4/build.sh), is the source/build reference for this map; the complete component source archive/patch closure has not been collected or reproduced.

| Native component | Installed version/revision | Upstream notice terms |
| --- | --- | --- |
| aom | 3.15.1 | BSD-2-Clause + AOM Patent License 1.0 |
| libarchive | 3.8.9 | BSD-2-Clause |
| cairo | 1.18.6 | MPL-1.1 |
| cgif | 0.5.4 | MIT |
| libexif | 0.6.26 | LGPLv3 via later-version clause |
| expat | 2.8.5 | MIT |
| libffi | 3.8.0 | MIT |
| fontconfig | 2.18.3 | Custom BSD-like fontconfig license |
| FreeType | 2.14.3 | FreeType License (FTL) |
| fribidi | 1.0.17 | LGPLv3 via later-version clause |
| glib | 2.90.0 | LGPLv3 via later-version clause |
| harfbuzz | 14.5.0 | MIT |
| libheif | 1.23.5 | LGPLv3 via later-version clause |
| highway | 1.4.0 | BSD-3-Clause |
| libimagequant | 2.4.1 | BSD-2-Clause |
| lcms | 2.19.1 | MIT |
| mozjpeg | 0826579 (upstream short revision) | zlib, IJG, BSD-3-Clause |
| pango | 1.58.2 | LGPLv3 via later-version clause |
| pixman | 0.46.4 | MIT |
| libpng | 1.6.58 | Custom libpng license |
| proxy-libintl | 0.5 | LGPLv3 via later-version clause |
| librsvg | 2.63.2 | LGPLv3 via later-version clause |
| libtiff | 4.7.2 | Custom BSD-like libtiff license |
| libultrahdr | 2.0.2 | MIT |
| libvips | 8.18.7 | LGPLv3 via later-version clause |
| libwebp | 1.6.0 | New BSD |
| libxml2 | 2.15.4 | MIT |
| zlib-ng | 2.3.3 | zlib |

Supplemental authentic texts: [LGPL-3.0](docs/third-party-licenses/LGPL-3.0-or-later.txt) and [GPL-3.0](docs/third-party-licenses/GPL-3.0-or-later.txt) from the pinned SPDX license-list release, [MPL-1.1](docs/third-party-licenses/MPL-1.1.txt) from Mozilla, and [FreeType 2.14.3 FTL](docs/third-party-licenses/FreeType-2.14.3-FTL.TXT) from that release. GNU origin requests failed (403/connectivity); the manifest records that and the actual successful SPDX source, rather than claiming GNU bytes were fetched. The general LGPL/GPL texts do not substitute for each library's copyright notices/source. The [AOM patent terms](https://aomedia.org/license/patent-license/) remain a source reference; an exact applicable bundled copy and remaining library-specific texts/credits still need assembling for any conveyed native artifact.

The native image-processing software is based in part on the work of the **FreeType Team** ([FreeType Project](https://freetype.org)); no endorsement is implied. This supplies the FTL documentation credit without inventing a copyright year. Source-file notices, changes and the final artifact's accompanying documentation still require verification.

## Single focused provenance attempt

On 2026-10-09, inspected the two exact official npm registry release records and published archives, without installation or package execution. SHA-512 matched each release's registry `dist.integrity`; archive SHA-256, full member lists and selected file/source hashes are retained in the manifest. This was one new lead (published archives), not a repeated repository search. No publisher was contacted.

| Component | What the authoritative archive establishes | Precise remaining evidence and release consequence |
| --- | --- | --- |
| client-only 0.0.1 | [Release record](https://registry.npmjs.org/client-only/0.0.1) and [archive](https://registry.npmjs.org/client-only/-/client-only-0.0.1.tgz) contain only `index.js`, `error.js`, `package.json`: no README/LICENSE/NOTICE, repository or gitHead. Empty index and error file exactly match the installed release. Earlier Next copy-recipe/file comparison confirms the copy chain. | Owner decision on 2026-10-09: **keep; accept this documented license-file gap** under declared MIT, with the styled-jsx/Next dependency chain and upstream repository links recorded above. Current traces list empty entry + metadata; full installs include the error code. This acceptance does not establish the exact original grant or cure the archive omission. Do not invent a React/Meta notice, apply Next's MIT notice as a cure, or remove the boundary safeguard. This does not establish a prohibition on isolated local database work. |
| @vercel/og 1.0.1 bundled by Next 16.4.0 | [Release record](https://registry.npmjs.org/%40vercel%2Fog/1.0.1)/[archive](https://registry.npmjs.org/@vercel/og/-/og-1.0.1.tgz) supply MPL text, README, and two source maps with 201/201 embedded sources each, including package TypeScript and JS dependency inputs. These are **partial authentic source evidence**. Source paths identify archive Satori 0.29.0, patched yoga-layout 3.2.1 and resvg-wasm 2.4.1; they do not establish the Next bundle's full version/source mapping. Both WASM files and Geist TTF exactly match Next's copy. Both JS bundle hashes differ, including after CRLF normalization; difference is not just a source-map trailer. | Need matching preferred source and build/patch mapping for **Next's actual JS bundle**, and exact native source/build/patches and applicable notices for the matching WASM files and other bundled inputs. Source maps contain wrappers/base64 WASM, not verified native C++/Rust sources. Registry's `vercel/og` commit `6c0c54f328a745f9cf4f4faa66566e93b51a1079` remains the earlier unavailable source reference (404); this attempt did not repeat that search. Do not advertise archive maps as corresponding source for Next's differing bundle. If a release conveys OG/WASM, resolve these gaps; otherwise verify supported exclusion of the unused files in the actual release artifact. |

The archive README's historical Noto Sans statement is not evidence of this bundle's font identity: the matching file is Geist-Regular.ttf. Upstream illustrative logos/images/links in copied READMEs are reference material, not application assets or permission to incorporate those images into the product.

## Explicit release requirements

Current M1a disposition (2026-10-09): revised automatic/conditional licenses, caniuse-lite/Sharp acceptance, client-only's accepted documented provenance gap, and named scoped keep exceptions are in the [brief](docs/project-brief.md#m1a-dependency-resolution-attempt--2026-10-09). The checker still fails at elkjs; its remaining findings are recorded decisions, not suppressed. The native map above retains all versions/terms and every identified outside-policy component is kept unmodified under the owner's scoped exception, with release verification required. OG is outside feature scope; installed copies are not automatically absent from an artifact. Optimization is disabled, but the full runtime trace still includes Sharp. Original legal texts remain unchanged. The manifest records four pre-existing CRLF-to-LF conversions (Sharp native LICENSE/README, Playwright LICENSE and TypeScript LICENSE), with stored hashes and the original source hashes retained; other entries are unchanged.

1. Apply the revised policy and named decisions; ship this document and applicable authentic license/attribution texts with the site. client-only's omission is accepted and no invented text is added. Remaining OG/native source and packaging gaps must be resolved or supported exclusions verified for any affected conveyed artifacts.
2. Check the final website's actual target OS/architecture, server/container and any transferred builder contents, browser chunks/data/fonts, and distribution relationships. Inventory remaining packages and embedded/native components; preserve their authentic licenses, applicable NOTICE/attribution, change notices and source access. No full closure of all lockfile entries, Next compiled components, browser bundles, optional binaries or build inputs is claimed.
3. Implement and verify supported exclusions and explicit notice copying when packaging is selected. Current tracing omits relevant Sharp notice files; this documentation task changes no packaging and supplies no release-ready source/relinking kit. Verify LGPL replacement/relinking and any applicable installation information using the actual artifact and recipient terms.
4. Review only components actually packaged in the future mobile client after framework/distribution selection, plus transferred backend artifacts separately. Server/tooling dependencies are not automatically mobile dependencies. Fonts, icons, templates and copied code need their own verified provenance.
5. Keep security reassessment separate: the README's unresolved braces advisory remains configuration-mitigated, not fixed. Refresh remains owner-confirmed recovered/resolved, with no proven root-cause code fix. Neither is cleared by this notice collection.

The original notice-collection checkpoint introduced no application assets, dependencies, packaging or project license. Owner-supplied academic documents' redistribution permission remains unverified; the private-repository intent does not establish university endorsement or authorization to publish them.

## M1b shared email case-mapping data — 2026-10-09

The server data and forward SQL migration derive from the official [Unicode 17.0.0 Character Database](https://www.unicode.org/Public/17.0.0/ucd/): UnicodeData, SpecialCasing and DerivedCoreProperties. Exact source SHA-256 values and generated artifact paths are in the [manifest](docs/third-party-licenses/manifest.json). The unmodified [Unicode License V3](docs/third-party-licenses/Unicode-17.0.0-LICENSE.txt) permits free use, modification and redistribution, including commercial use, with its copyright/permission notice in copies or associated documentation. Preserve that text with conveyed derived data/SQL and do not imply Unicode endorsement. This is a focused new-data review; it changes no npm dependency or project license and does not clear outstanding release obligations.

## Security checkpoint license refresh — 2026-10-25

The dated sections above are historical package evidence. Current direct Next/plugin versions are 16.4.3; Prisma CLI/client/adapter are 7.10.1. Changed-package grants were read against lockfile/registry declarations. The following authentic installed texts and their exact hashes/sources are recorded under securityCheckpoint20261025 in the existing manifest; unchanged evidence is retained. Same-release @next/env, ESLint plugin and SWC packages omit license files: their MIT declarations were corroborated against the exact official Next v16.4.3 license, which matches the installed Next license bytes. This does not clear bundled/native dependencies.

| Package/version | Preserved actual grant |
| --- | --- |
| @prisma/adapter-pg 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma--adapter-pg-7.10.1-LICENSE) |
| @prisma/client 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma--client-7.10.1-LICENSE) |
| @prisma/client-runtime-utils 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma--client-runtime-utils-7.10.1-LICENSE) |
| @prisma/config 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma--config-7.10.1-LICENSE) |
| @prisma/debug 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma--debug-7.10.1-LICENSE) |
| @prisma/driver-adapter-utils 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma--driver-adapter-utils-7.10.1-LICENSE) |
| @prisma/engines 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma--engines-7.10.1-LICENSE) |
| @prisma/engines-version 8.1.0-1.d1b3f377ca835d73fd50954a5e22128b9ebdd6b8 | [Apache-2.0](docs/third-party-licenses/prisma--engines-version-8.1.0-1.d1b3f377ca835d73fd50954a5e22128b9ebdd6b8-LICENSE) |
| @prisma/get-platform 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma--get-platform-7.10.1-LICENSE) |
| @prisma/fetch-engine 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma--fetch-engine-7.10.1-LICENSE) |
| deepmerge-ts 8.0.2 | [BSD-3-Clause](docs/third-party-licenses/deepmerge-ts-8.0.2-LICENSE) |
| fast-uri 3.1.9 | [BSD-3-Clause](docs/third-party-licenses/fast-uri-3.1.9-LICENSE) |
| mysql2 3.24.4 | [MIT](docs/third-party-licenses/mysql2-3.24.4-License) |
| next 16.4.3 | [MIT](docs/third-party-licenses/next-16.4.3-license.md) |
| pkg-types 2.4.0 | [MIT](docs/third-party-licenses/pkg-types-2.4.0-LICENSE) |
| prisma 7.10.1 | [Apache-2.0](docs/third-party-licenses/prisma-7.10.1-LICENSE) |
| zod 4.6.7 | [MIT](docs/third-party-licenses/zod-4.6.7-LICENSE) |
| sql-escaper 1.5.2 | [MIT](docs/third-party-licenses/sql-escaper-1.5.2-LICENSE) |

No new nonpermissive terms were introduced by the changed packages inspected. Full/production metadata still contains the existing scoped exceptions described in the brief; source/notice gaps and final hosting/native/bundle artifact verification remain open. Metadata and this limited text collection do not certify the full tree. The SQL escaper is a transitive mysql2 tooling dependency; no MySQL feature/provider or direct dependency was added.

## UI rebuild fonts — 2026-11-26

The rebuilt interface self-hosts IBM Plex Sans and IBM Plex Sans Arabic, which are bundled into the website and served to browsers. No font is loaded from Google or another third-party origin at runtime.

| Font/version | Files incorporated | Preserved actual grant |
| --- | --- | --- |
| IBM Plex Sans 2.0.0 (`@ibm/plex-sans`) | `src/ui/fonts/IBMPlexSans-{Regular,Medium,SemiBold,Bold}.woff2` (complete) and `IBMPlexSans-{Regular,Medium,SemiBold,Bold}-Latin1.woff2` (IBM's own Latin-1 split) | [SIL OFL 1.1](docs/third-party-licenses/ibm-plex-OFL-1.1.txt), copyright © 2017 IBM Corp., Reserved Font Name "Plex" |
| IBM Plex Sans Arabic 1.1.0 (`@ibm/plex-sans-arabic`) | `src/ui/fonts/IBMPlexSansArabic-{Regular,Medium,SemiBold,Bold}.woff2` | Same OFL text (byte-identical in both packages) |

The files were extracted from IBM's official npm tarballs. Each tarball's registry integrity was checked by `npm pack`, and the woff2 files are copied byte for byte, without modification or re-subsetting. Because they are not Modified Versions, the OFL Reserved Font Name condition is not triggered. A copy of the licence ships next to the fonts as `src/ui/fonts/OFL.txt`. The packages themselves are not installed: both `@ibm/plex-sans` and `@ibm/plex-sans-arabic` declare a telemetry `postinstall` script (`ibmtelemetry`), which copying the files avoids. Tarball integrity values and per-file SHA-256 hashes are recorded under `uiRebuildFonts20261126` in the [manifest](docs/third-party-licenses/manifest.json). The OFL allows bundling and redistribution with software, including commercial use, as long as the fonts are not sold on their own. It requires that the copyright notice and licence travel with the fonts.

## Accessibility test tooling — 2026-12-11

Stage 8 checkpoint (b1) adds one exactly pinned devDependency for the browser tests, `@axe-core/playwright` 4.14.1, which brings `axe-core` 4.14.1. They run only in Playwright during tests and are not part of the website: after the install, `npm run build` produced no axe code in `.next/static` or `.next/server` (searched for `axe v4`, `Deque Systems` and `axe-core`), and `npm run size:client-js` reported the same sizes as before the install.

| Package/version | Role | Preserved upstream material |
| --- | --- | --- |
| @axe-core/playwright 4.14.1 | Browser test tooling: runs the accessibility scan from Playwright | [MPL-2.0](docs/third-party-licenses/axe-core--playwright-4.14.1-LICENSE); [source](https://github.com/dequelabs/axe-core-npm) |
| axe-core 4.14.1 | Accessibility rules engine, injected into the test browser by the package above | [MPL-2.0](docs/third-party-licenses/axe-core-4.14.1-LICENSE), [notices for bundled MIT and ISC components](docs/third-party-licenses/axe-core-4.14.1-LICENSE-3RD-PARTY.txt); [source](https://github.com/dequelabs/axe-core) |

The three files were copied unmodified from the installed packages, and each is byte-identical (`cmp`) to the same file in the official npm tarball, whose registry integrity was checked. Tarball integrity, SHA-256 and byte counts are in the [manifest](docs/third-party-licenses/manifest.json). The two MPL-2.0 texts are the same apart from a final newline. MPL-2.0 is file-level copyleft: its conditions (sections 3.1 to 3.3) apply when the covered files are distributed, in source or executable form or inside a larger work, and section 3.4 keeps their licence notices intact. In our reading (not legal advice), running them unmodified in our tests is not distribution. If they are ever distributed, for example in shared tooling, they stay under MPL-2.0 and recipients are told where the source is; `axe.js` carries its own MPL-2.0 header for this. Both accessibility specs turn Playwright traces off (`test.use({ trace: "off" })`), so a failing scan does not leave a trace file that holds the injected `axe.js`. `axe.js` also bundles MIT- and ISC-licensed components (colorjs.io, core-js-pure, css-selector-parser, doT.js, emoji-regex, es6-iterator, es6-promise, event-emitter, is-promise, lru-queue, typedarray, weakmap-polyfill; d, es5-ext, es6-symbol, es6-weak-map, ext, memoizee, next-tick, timers-ext, type), whose notices are in the copied `LICENSE-3RD-PARTY.txt`. No new advisories: OSV and the npm audit endpoint reported none for either package on 2026-12-11, and `npm audit` still shows only the recorded `effect` chain.
