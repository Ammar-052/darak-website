# -*- coding: utf-8 -*-
"""Answer "why won't the staff passcode work?" without printing the passcode.

    python tools/check-passcode.py           does it match?
    python tools/check-passcode.py --show    print the passcode itself

It reads STAFF-PASSCODE.local and assets/js/config.js, runs the passcode
through exactly the derivation assets/js/account.js runs in the browser, and
says whether the two agree. It prints a verdict, never the passcode: the
secret stays in the file it is already in.

When it says they DISAGREE, the saved passcode is not the one the site is
checking against -- somebody has run set-passcode.py since, or edited the
config block, or restored one file and not the other. The fix is to run
tools/set-passcode.py and set them both again from one act.
"""
import binascii
import hashlib
import io
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CONFIG = os.path.join(ROOT, "assets", "js", "config.js")
SECRET_FILE = os.path.join(ROOT, "STAFF-PASSCODE.local")


def stored_derivation():
    """salt, iterations, hash -- as the browser will read them."""
    text = io.open(CONFIG, encoding="utf-8").read()
    block = re.search(
        r"staff_passcode:\s*\{(.*?)\}", text, re.S)
    if not block:
        legacy = re.search(r"staff_passcode_sha256:\s*'([0-9a-f]*)'", text)
        if legacy:
            return None, None, legacy.group(1), "sha256"
        return None, None, None, "none"
    body = block.group(1)
    salt = re.search(r"salt:\s*'([0-9a-f]*)'", body)
    iters = re.search(r"iterations:\s*(\d+)", body)
    h = re.search(r"hash:\s*'([0-9a-f]*)'", body)
    return (salt.group(1) if salt else None,
            int(iters.group(1)) if iters else None,
            h.group(1) if h else None,
            "pbkdf2")


def saved_passcode():
    """The passcode line out of STAFF-PASSCODE.local.

    set-passcode.py --random writes a short note with the passcode indented
    by four spaces on a line of its own. A passcode typed by hand is not
    written to that file at all, so an absent file is not an error -- it
    means somebody chose their own and kept it elsewhere.
    """
    if not os.path.exists(SECRET_FILE):
        return None, "absent"
    lines = io.open(SECRET_FILE, encoding="utf-8").read().split("\n")
    # The indented line, which is how the note marks it.
    for ln in lines:
        if ln.startswith("    ") and ln.strip():
            return ln.strip(), "indented"
    # A file holding nothing but the passcode is just as valid.
    real = [ln.strip() for ln in lines if ln.strip()]
    if len(real) == 1:
        return real[0], "bare"
    return None, "unreadable"


def show():
    """Print the passcode and nothing else.

    It is the user's own secret, on the user's own machine, and the whole
    reason they are running this is that they cannot find it. Printing the
    file would bury it in the note again; printing the line is the answer
    to the question actually being asked.
    """
    code, how = saved_passcode()
    if how == "absent":
        print("STAFF-PASSCODE.local is not here, so there is nothing to show.")
        print("Set a new passcode you will remember:")
        print("  python tools/set-passcode.py")
        return 1
    if not code:
        print("STAFF-PASSCODE.local is here but no line in it looks like the")
        print("passcode. Open it and read it yourself.")
        return 1
    print(code)
    return 0


def main():
    if "--show" in sys.argv[1:]:
        return show()
    salt, iters, want, kind = stored_derivation()

    print("config.js")
    if kind == "none":
        print("  no passcode is set at all -- nothing can open the staff pages.")
        print("  Run: python tools/set-passcode.py")
        return 1
    if kind == "sha256":
        print("  still on the old plain SHA-256 setting (no salt, no iterations).")
        print("  Run: python tools/set-passcode.py   to replace it.")
    else:
        print("  PBKDF2-HMAC-SHA256, %s iterations, %d-bit salt."
              % ("{:,}".format(iters or 0), 4 * len(salt or "")))
    if not want:
        print("  ...but the stored hash is empty. Run set-passcode.py.")
        return 1

    code, how = saved_passcode()
    print("STAFF-PASSCODE.local")
    if how == "absent":
        print("  not here. Either the passcode was typed by hand (set-passcode.py")
        print("  without --random never writes this file), or the file was lost.")
        print("  Nothing can be checked. If the passcode is also forgotten, run:")
        print("    python tools/set-passcode.py --random")
        return 1
    if how == "unreadable":
        print("  found, but no single line looks like the passcode.")
        print("  Expected the note set-passcode.py writes, or a file holding")
        print("  nothing but the passcode itself.")
        return 1
    print("  found: %d characters%s." % (len(code), ", on the indented line"
                                         if how == "indented" else ""))

    if kind == "pbkdf2":
        got = binascii.hexlify(hashlib.pbkdf2_hmac(
            "sha256", code.encode("utf-8"), binascii.unhexlify(salt),
            iters, len(want) // 2)).decode("ascii")
    else:
        got = hashlib.sha256(code.encode("utf-8")).hexdigest()

    print()
    if got == want:
        print("MATCH. The saved passcode is the one the site checks against.")
        print()
        print("So if it is being refused in the browser, the passcode is not")
        print("the problem. Check, in this order:")
        print("  1. Are you typing the INDENTED line only -- not the heading,")
        print("     and not the sentence around it?")
        print("  2. Is the page open over http://localhost or https://?")
        print("     Opening the .html file directly gives the browser no")
        print("     crypto.subtle, and the check cannot run at all.")
        print("  3. Is the page serving a stale config.js? Run")
        print("     python bump-version.py, then reload.")
        return 0

    print("DISAGREE. The saved passcode is NOT the one the site checks against.")
    print()
    print("Something set one of them without the other: set-passcode.py run")
    print("again since the file was written, the config block edited by hand,")
    print("or one of the two files restored from an older copy.")
    print()
    print("Fix both in one act:")
    print("  python tools/set-passcode.py --random     (writes a new one here)")
    print("  python tools/set-passcode.py              (choose it yourself)")
    print("then python bump-version.py, and commit config.js.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
