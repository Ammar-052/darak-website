#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Set the staff passcode for staff.html.

    python tools/set-passcode.py              type your own, twice, hidden
    python tools/set-passcode.py --random     generate a strong one for you

WHAT THIS WRITES, AND WHY IT IS NOT JUST A HASH

The site is static: assets/js/config.js is downloaded by every visitor, so
whatever verifies the passcode is public. A plain SHA-256 of a passcode is
therefore a free gift to anyone who wants it -- a graphics card tries
billions of SHA-256 guesses a second, and a passcode built out of the
company name falls in well under a second.

So the stored value is PBKDF2-HMAC-SHA256 with a random salt and a quarter
of a million iterations. The salt kills rainbow tables; the iterations make
each guess cost about a millisecond instead of a nanosecond, which turns a
one-second attack into weeks of them. The honest sentence is still the one
in assets/js/account.js: this keeps a passer-by out of a tool that would
only confuse them. What actually stops an outsider publishing a listing is
push access to the repository.

THE PASSCODE ITSELF IS NEVER WRITTEN TO THE REPOSITORY. With --random it is
saved to STAFF-PASSCODE.local, which .gitignore already excludes.
"""

import argparse
import binascii
import getpass
import hashlib
import io
import os
import re
import secrets
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CONFIG = os.path.join(ROOT, "assets", "js", "config.js")
SECRET_FILE = os.path.join(ROOT, "STAFF-PASSCODE.local")

ITERATIONS = 250000
SALT_BYTES = 16
KEY_BYTES = 32

# Short, unambiguous, easy to read aloud down a phone line and easy to type
# on an Egyptian phone keyboard. No words that sound alike, nothing that
# needs spelling out.
WORDS = """
amber anchor autumn basil beacon bridge bronze cactus canvas cedar cobalt
comet copper coral cotton crimson crystal delta desert diamond dolphin ember
falcon fennel forest garnet ginger granite harbour harvest hazel indigo
ivory jasmine jungle juniper lagoon lantern lemon lily linen lotus maple
marble meadow mint mosaic nectar nickel oasis olive onyx opal orchid oxide
palm papyrus pearl pepper pewter pigeon pine plaza pollen poppy quartz
quince rain raven reef river rosemary saffron sage sahara salt sapphire
satin shore silk silver sparrow spruce stone storm sugar summer sunset
tangerine teal thistle thyme topaz tulip turquoise valley vanilla velvet
violet walnut willow winter zinc
""".split()


def derive(passcode, salt_bytes):
    """The same derivation account.js does with crypto.subtle."""
    raw = hashlib.pbkdf2_hmac(
        "sha256", passcode.encode("utf-8"), salt_bytes, ITERATIONS, KEY_BYTES
    )
    return binascii.hexlify(raw).decode("ascii")


def make_passphrase(words=5):
    """Five words out of ~110 is about 34 bits on its own; the two digits and
    the iteration count are what carry it. Readable beats clever here: a
    passcode nobody can say down a phone gets written on a sticky note."""
    picked = [secrets.choice(WORDS) for _ in range(words)]
    return "-".join(picked) + "-" + str(secrets.randbelow(90) + 10)


def read_passcode():
    while True:
        first = getpass.getpass("New staff passcode: ")
        if len(first.strip()) < 10:
            print("  Too short. Use at least 10 characters -- the stored value is public.")
            continue
        again = getpass.getpass("Type it again:      ")
        if first != again:
            print("  Those did not match. Again.")
            continue
        return first.strip()


BLOCK = """    /* The passcode on staff.html.

       Set it with:  python tools/set-passcode.py
       The passcode itself is never stored here -- only PBKDF2-HMAC-SHA256
       of it, with the random salt below and %(it)s iterations. See the
       header of tools/set-passcode.py for why it is not a plain hash, and
       the header of assets/js/account.js for what this gate is and is not.
       It keeps a passer-by out of a tool that would only confuse them. What
       actually stops an outsider publishing a listing is push access to the
       repository. */
    staff_passcode: {
      salt: '%(salt)s',
      iterations: %(it)d,
      hash: '%(hash)s'
    }"""


def write_config(salt_hex, hash_hex):
    with io.open(CONFIG, encoding="utf-8") as f:
        text = f.read()

    new = BLOCK % {"salt": salt_hex, "it": ITERATIONS, "hash": hash_hex}

    # Either replace the block we wrote last time, or the old single-hash
    # setting it replaced. Both end the options object, so neither has a
    # trailing comma.
    pbkdf2 = re.compile(
        r"[ \t]*/\* The passcode on staff\.html\..*?\n"
        r"[ \t]*staff_passcode: \{.*?\n[ \t]*\}",
        re.S,
    )
    legacy = re.compile(
        r"[ \t]*/\* The passcode on staff\.html.*?\n"
        r"[ \t]*staff_passcode_sha256: '[0-9a-f]*'",
        re.S,
    )

    if pbkdf2.search(text):
        text = pbkdf2.sub(lambda m: new, text, count=1)
    elif legacy.search(text):
        text = legacy.sub(lambda m: new, text, count=1)
    else:
        sys.exit(
            "Could not find the passcode setting in assets/js/config.js.\n"
            "Nothing was changed. Put the block below inside options: by hand.\n\n" + new
        )

    with io.open(CONFIG, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def write_secret_file(passcode):
    """The one copy of the passcode, kept outside the repository.

    Written however the passcode was chosen, not only for --random. The
    alternative -- leaving the old file in place because this passcode was
    typed by hand -- means the file the gate points you at, and the file
    check-passcode.py compares against, are both wrong while looking right.
    A stale answer is harder to see through than a missing one.

    The note says in its first sentence that the passcode is the indented
    line, because the file NAME reading like a passcode is exactly what went
    wrong the first time somebody was sent here.
    """
    with io.open(SECRET_FILE, "w", encoding="utf-8", newline="\n") as f:
        f.write(
            "DARAK - STAFF PASSCODE\n"
            "======================\n\n"
            "THE PASSCODE IS THE INDENTED LINE BELOW. It is not the name of\n"
            "this file, and it is not any of this writing around it.\n\n"
            "    " + passcode + "\n\n"
            "Type that into the passcode box on staff.html or admin.html.\n"
            "  python tools/check-passcode.py --show   prints it again\n"
            "  python tools/check-passcode.py          says if it still works\n"
            "  python tools/set-passcode.py            changes it\n\n"
            "It is the only copy: the repository holds only PBKDF2 of it,\n"
            "which cannot be turned back into this text. Give it to the\n"
            "people at Darak who need the staff tools, and to nobody else.\n\n"
            "This file is listed in .gitignore and is never pushed. If you\n"
            "move the project to another machine it does not come with it --\n"
            "keep the passcode somewhere you will still have it then.\n"
        )


def main():
    ap = argparse.ArgumentParser(description="Set the staff passcode for staff.html.")
    ap.add_argument(
        "--random",
        action="store_true",
        help="generate a passphrase instead of asking you to choose one",
    )
    ap.add_argument(
        "--no-save",
        action="store_true",
        help="keep no copy in STAFF-PASSCODE.local, and delete any old one",
    )
    args = ap.parse_args()

    if args.random:
        passcode = make_passphrase()
    else:
        passcode = read_passcode()

    salt = secrets.token_bytes(SALT_BYTES)
    salt_hex = binascii.hexlify(salt).decode("ascii")
    hash_hex = derive(passcode, salt)

    write_config(salt_hex, hash_hex)

    if args.no_save:
        # Asked to keep no copy -- so make sure no OLD copy survives either.
        # Both the gate and check-passcode.py send you to that file; left
        # behind, it would answer with the passcode that stopped working a
        # moment ago, which is worse than answering nothing.
        if os.path.exists(SECRET_FILE):
            os.remove(SECRET_FILE)
            print("STAFF-PASSCODE.local deleted -- it held the previous passcode.")
        print("Passcode set. Nothing on this machine holds it, so do not forget it.")
    else:
        write_secret_file(passcode)
        print("Passcode set, and saved to STAFF-PASSCODE.local (git-ignored).")
        print("  python tools/check-passcode.py --show   prints it back to you.")

    print("assets/js/config.js updated: PBKDF2, %d iterations, fresh salt." % ITERATIONS)
    print("Now run:  python bump-version.py   then commit and push.")


if __name__ == "__main__":
    main()
