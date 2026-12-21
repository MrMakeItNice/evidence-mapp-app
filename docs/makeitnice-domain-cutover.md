# Make It Nice domain cutover

## Status — December 8, 2026

**Prepared for review; domain cutover has not been performed.** The target is `https://www.makeitnice.org/`, opening Evidence Atlas with links to the other projects. The current public address remains `https://mrmakeitnice.github.io/evidence-mapp-app/`.

Navigation PR [#504](https://github.com/MrMakeItNice/evidence-mapp-app/pull/504) is merged at `779d260dad0bc1251eeb550c0dc2fabef9ef30f9`; its five CI workflows passed. The latest Pages deployment uses GitHub's `dynamic/pages/pages-build-deployment` workflow, named **pages build and deployment**, on `main`. The README documents **Deploy from a branch → main → /(root)**; confirm the actual publishing source in [Pages settings](https://github.com/MrMakeItNice/evidence-mapp-app/settings/pages) before activation.

The GitHub settings browser is signed out; connected repository tools can prepare and merge source changes. GoDaddy is signed out and presents updated terms requiring the user's review during sign-in. Obtain GoDaddy access before starting the coordinated change. Direct Pages settings changes may also require an authenticated GitHub browser session. No domain, DNS, or HTTPS setting has been changed by this preparation.

## Observed DNS and intended changes

These are the web-hosting records observed during this task, not a complete DNS-zone export. Recheck and save the full zone and TTLs before editing.

| Type | Name | Observed value | Intended value |
| --- | --- | --- | --- |
| A | `@` | `185.230.63.107` | Replace with the four GitHub addresses below |
| CNAME | `www` | `pointing.wixdns.net` | `mrmakeitnice.github.io` |
| NS | `@` | `ns11.domaincontrol.com` | Keep |
| NS | `@` | `ns12.domaincontrol.com` | Keep |

Create one `@` A record for each target:

```text
185.199.108.153
185.199.109.153
185.199.110.153
185.199.111.153
```

The `www` CNAME contains only `mrmakeitnice.github.io`, without a protocol or repository path. GitHub documents these targets and the apex-to-`www` redirect when both names are configured. [1]

Keep nameservers, MX records, email-related TXT/CNAME records, verification records, and unrelated subdomains. Inspect any additional `@` or `www` A/AAAA/ALIAS/ANAME records before changing them; conflicting web-host records can prevent certificate issuance. [3]

## Cutover sequence

1. **Prepare access and recovery.** Sign in to GoDaddy and GitHub. Save the current DNS zone, TTLs and Pages settings. Keep the existing Wix site available for rollback.
2. **Verify ownership.** In the GitHub account's Pages settings, verify `makeitnice.org` using the exact TXT record GitHub supplies. Keep that TXT record after verification. This also covers the immediate `www` subdomain. [2]
3. **Configure GitHub before changing web DNS.** Set the repository's Pages custom domain to `www.makeitnice.org`. If publishing from `main` at the root, ensure the published root `CNAME` contains exactly `www.makeitnice.org` plus a newline; saving through Pages settings may create that commit automatically. If a custom Actions publishing source is configured, its Pages setting controls the domain and a `CNAME` file alone is ignored. [1]
4. **Change the two web destinations at GoDaddy.** Replace the observed Wix apex A record with the four A records above, and replace the `www` CNAME target. Preserve other records. Do not change nameservers.
5. **Finish HTTPS.** Confirm GitHub's domain/DNS check succeeds, allow certificate provisioning to complete, and enable **Enforce HTTPS**. Certificate errors require checking the actual DNS and certificate state before retrying. [3]
6. **Publish address metadata with the cutover.** Update the homepage and legacy-preview canonical URLs, and README website links, to the confirmed canonical address. Keep unactivated changes on a pending branch until access is available.

DNS propagation and HTTPS availability can take up to 24 hours. [1] Once a custom domain is active, do not assume the old GitHub address remains an independent fallback; check its redirect behavior.

## Completion checks

- Both `https://makeitnice.org/` and `https://www.makeitnice.org/` reach Evidence Atlas at the canonical `www` address with valid HTTPS.
- The globe, Global News Pulse and reviewed reporting load; `global-evidence-pulse.json`, `public-media-reports.json` and JS modules return successfully.
- `our-websites.html`, a case/library page and a deep link work; project destinations retain their existing access rules.
- Old GitHub homepage and deep links reach the corresponding new pages without loops or lost query parameters.
- Desktop and mobile navigation work. The owner workspace remains protected; a fresh sign-in may be needed on the new origin.
- Recheck unchanged email and unrelated DNS records against the saved zone. Record the final Pages deployment, DNS results and HTTPS result before declaring the move complete.

## Rollback

Restore the saved web records (`@` A `185.230.63.107`; `www` CNAME `pointing.wixdns.net`) and their previous TTLs, leaving unrelated records untouched. After confirming authoritative DNS points back to Wix, remove the repository's custom-domain setting and remove/revert the activated root `CNAME` if present. Revert only domain-specific canonical/documentation changes, keeping the merged project navigation. Verify the Wix domain and original GitHub Pages URL both work again. Keep the GitHub ownership TXT record. [2]

## Authoritative references

1. [GitHub: Managing a custom domain for your GitHub Pages site](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
2. [GitHub: Verifying your custom domain for GitHub Pages](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages)
3. [GitHub: Securing your GitHub Pages site with HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)
