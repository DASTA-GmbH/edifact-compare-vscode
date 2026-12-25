"""Read-only validation of the release selected by the operator. Never runs release code."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request
from xml.etree import ElementTree
from zipfile import ZipFile

REPO = "DASTA-GmbH/edifact-compare-vscode"
OWNER = "dasta-gmbh"
NAME = "edifact-compare"
HOME = "https://www.dasta-gmbh.de/en/insights/edifact-compare/"
FIRST = "0befb0c6d0a1938f14e2c1de4a76b70758fdb61e507d723effbf7ca0a96c7ba5"
LIMIT = 8 * 1024 * 1024
# Review packaging changes when the extension grows.
FILES = {"changelog.md": "CHANGELOG.md", "LICENSE.txt": "LICENSE", "readme.md": "README.md"}
for key in ("icon.png", "package.json", "package.nls.de.json", "package.nls.json",
            "examples/ORDERS.edi", "examples/ORDRSP.edi", "src/compare.js",
            "src/extension.js", "src/input.js", "src/parse.js", "src/report.js"):
    FILES[key] = key


def require(ok, message):
    if not ok:
        raise ValueError(message)


def validate_inputs(version, digest):
    require(re.fullmatch(r"(?:0|[1-9][0-9]{0,8})(?:\.(?:0|[1-9][0-9]{0,8})){2}", version), "Expected X.Y.Z")
    require(re.fullmatch("[0-9a-f]{64}", digest), "Expected SHA-256 in lowercase")
    require(version != "0.1.1" or digest == FIRST, "Unexpected 0.1.1 digest")


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "DASTA-EDIFACT-release-check"})
    # Only GitHub release metadata needs authentication. Never forward the
    # credential to redirects, release downloads, source archives or stores.
    if re.fullmatch(r"https://api\.github\.com/repos/" + re.escape(REPO) +
                    r"/releases/tags/v[0-9]+\.[0-9]+\.[0-9]+", url):
        token = os.environ.get("RELEASE_METADATA_TOKEN")
        if os.environ.get("GITHUB_ACTIONS") == "true":
            require(token, "Missing GitHub Actions token for release metadata")
        if token:
            request.add_unredirected_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(request, timeout=30) as response:
        data = response.read(LIMIT + 1)
        require(response.status == 200 and len(data) <= LIMIT, "Unexpected status or size")
        return data


def package_files(data):
    with ZipFile(io.BytesIO(data)) as archive:
        items = archive.infolist()
        require(len(items) == len(set(archive.namelist())) and
                sum(f.file_size for f in items) <= LIMIT, "Duplicate file or oversized archive")
        return {f.filename: archive.read(f) for f in items if not f.is_dir()}


def validate_package(data, source, version, digest):
    require(hashlib.sha256(data).hexdigest() == digest, "VSIX checksum mismatch")
    files = package_files(data)
    expected = {"extension/" + name for name in FILES} | {"extension.vsixmanifest", "[Content_Types].xml"}
    require(set(files) == expected, "Review the VSIX file list")
    root = "edifact-compare-vscode-" + version + "/"
    sources = package_files(source)
    for name, path in FILES.items():
        require(files["extension/" + name] == sources[root + path], "Source mismatch: " + name)
    manifest = json.loads(files["extension/package.json"])
    require((manifest["publisher"], manifest["name"], manifest["version"]) ==
            (OWNER, NAME, version), "Unexpected extension identity")
    require(manifest["homepage"] == HOME and manifest["license"] == "Apache-2.0" and
            manifest["repository"]["url"] == "https://github.com/" + REPO + ".git", "Metadata mismatch")
    xml = ElementTree.fromstring(files["extension.vsixmanifest"])
    identity, = xml.findall("./{*}Metadata/{*}Identity")
    require([identity.get(k) for k in ("Publisher", "Id", "Version")] ==
            [OWNER, NAME, version], "Invalid XML identity")


def release(version, digest):
    validate_inputs(version, digest)
    tag = "v" + version
    filename = NAME + "-" + version + ".vsix"
    meta = json.loads(fetch(f"https://api.github.com/repos/{REPO}/releases/tags/{tag}"))
    require(meta["tag_name"] == tag and not meta["draft"] and not meta["prerelease"], "Stable release required")
    asset, = [a for a in meta["assets"] if a["name"].endswith(".vsix")]
    url = f"https://github.com/{REPO}/releases/download/{tag}/{filename}"
    require(asset["name"] == filename and asset["state"] == "uploaded" and
            asset["browser_download_url"] == url and asset["digest"] == "sha256:" + digest,
            "Unexpected release asset")
    data = fetch(url)
    source = fetch(f"https://codeload.github.com/{REPO}/zip/refs/tags/{tag}")
    validate_package(data, source, version, digest)
    return data


def check_registry(target, version):
    if target == "open-vsx":
        ns = json.loads(fetch(f"https://open-vsx.org/api/{OWNER}"))
        require(ns["name"] == OWNER and ns["verified"] is True, "Namespace ownership not confirmed")
        current = json.loads(fetch(f"https://open-vsx.org/api/{OWNER}/{NAME}/latest"))
        require(current["namespace"] == OWNER and current["name"] == NAME and
                current.get("downloadable") is True, "An active Open VSX release is required")
        url = f"https://open-vsx.org/api/{OWNER}/{NAME}/{version}"
    else:
        require(target == "microsoft", "Unknown target")
        url = ("https://marketplace.visualstudio.com/_apis/public/gallery/publishers/"
               f"{OWNER}/vsextensions/{NAME}/{version}/vspackage")
    try:
        fetch(url)
    except urllib.error.HTTPError as error:
        with error:
            if error.code == 404:
                body = json.loads(error.read(65536))
                if target == "microsoft":
                    require(body.get("typeKey") == "ExtensionAssetNotFoundException", "Unexpected Microsoft 404")
                else:
                    require(body.get("error") == f"Extension not found: {OWNER}.{NAME} {version}", "Unexpected Open VSX 404")
                return
            raise
    raise ValueError("Version already public. No upload.")


if __name__ == "__main__":
    target, = sys.argv[1:]
    version, digest = os.environ["VERSION"], os.environ["SHA256"]
    payload = release(version, digest)
    if target != "check":
        check_registry(target, version)
        with Path("reviewed.vsix").open("xb") as output:
            output.write(payload)
    print(f"Verified {OWNER}.{NAME} {version} SHA-256 {digest}")
