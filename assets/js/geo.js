/* =============================================================================
   DARAK — MADINATY, ACTUALLY TO SCALE
   =============================================================================
   The group plan used to be eleven tiles on a CSS grid with a note admitting
   it was a schematic. This is the real thing: the outlines below are
   OpenStreetMap's own, downloaded from the Overpass API, projected and
   simplified into SVG paths. B10 is where B10 is.

   WHY IT IS BAKED IN RATHER THAN FETCHED
   A tile server or a mapping library would mean a third party between a
   buyer and the page -- an API key to leak, a script to go down, a request
   that tells somebody else which flats Darak's customers are looking at.
   These are a few kilobytes of coordinates. They do not change.

   THE PROJECTION
   Equirectangular, with the longitude scaled by cos(latitude) so the shapes
   are not stretched. Across five kilometres that is accurate to a few
   metres: far better than a map at this size can show.

   WHAT IS NOT HERE, AND WHY
   OpenStreetMap has no outline it calls B6 or B11. It does have ways named
   "Buildings 6" and "مباني 11" in roughly the right places -- but it also
   has a "مباني 12 service area" sitting 1.7 km from the way it calls B12,
   so the مباني numbering cannot be trusted to match the B numbering.
   Guessing would put units on the wrong side of the compound, so those two
   groups are listed beside the map instead of drawn on it. If you know
   where they are, they can be added in a minute.

   Data © OpenStreetMap contributors, ODbL. Attribution is on the map.
   Regenerate with the script in the scratchpad if the outlines ever change.
   ========================================================================== */

window.DARAK_GEO = (function () {
  'use strict';

  /* The drawing is 1000 x 526 units; every path and label is in that frame. */
  const BOX = { w: 1000.0, h: 526.0 };

  const SHAPES = {
    OUTLINE:  { kind: 'outline', at: [493.8, 267.4], d: ['M0.0 241.9 163.8 215.8 200.5 158.3 182.6 133.2 210.7 97.6 327.9 43.9 361.9 30.5 462.0 12.2 506.3 0.0 536.3 0.0 624.3 28.1 718.4 75.3 886.5 77.0 890.7 279.3 898.3 303.9 1000.0 303.8 997.5 393.4 787.7 394.7 786.1 463.7 345.6 465.0 293.7 526.0 164.9 525.6 96.9 377.1 79.5 361.2 28.2 341.0 11.4 322.0Z'] },
    B1:       { kind: 'zone', at: [446.7, 152.6], d: ['M419.0 215.8 411.5 184.7 393.2 124.8 395.2 117.9 427.0 100.8 448.6 94.9 474.5 97.5 485.1 100.6 489.4 106.5 489.7 198.8 484.8 202.4 460.1 206.8 422.5 217.8 419.7 217.0Z'] },
    B10:      { kind: 'zone', at: [642.5, 357.9], d: ['M579.1 368.3 587.4 345.9 617.6 296.5 670.9 330.3 694.7 347.5 707.1 362.9 712.9 375.8 712.3 380.0 705.7 387.2 687.3 395.7 670.0 399.7 649.2 400.5 623.0 395.6 599.1 386.3 581.5 376.5 578.5 369.8Z'] },
    B12:      { kind: 'zone', at: [781.7, 377.7], d: ['M721.6 453.5 717.3 441.5 715.7 426.7 716.6 413.1 721.1 390.1 728.3 381.2 737.1 376.1 747.7 366.3 761.4 351.1 780.8 324.2 837.5 340.0 867.2 358.3 869.4 361.5 860.7 375.1 845.0 383.2 793.1 383.9 782.4 386.4 775.0 390.3 763.9 401.3 753.3 427.3 746.9 436.3 739.6 443.4 724.0 452.9Z'] },
    B14:      { kind: 'zone', at: [792.7, 197.8], d: ['M744.8 194.8 747.6 212.4 754.6 228.7 772.3 250.8 776.8 250.2 821.2 229.8 834.5 225.7 848.7 225.2 850.5 222.1 843.3 198.7 830.2 175.6 817.6 162.0 789.0 141.5 775.6 143.9 747.0 184.8 744.5 192.6Z'] },
    B15:      { kind: 'zone', at: [826.3, 279.1], d: ['M774.6 258.0 779.3 271.0 781.2 282.5 781.3 298.9 782.6 300.6 799.2 302.5 811.4 306.3 845.0 325.2 862.0 332.5 872.2 333.1 871.7 306.1 858.6 281.1 853.0 263.3 851.4 227.5 826.2 231.6 775.1 255.2Z'] },
    B2:       { kind: 'zone', at: [519.7, 156.9], d: ['M495.3 106.2 493.3 107.7 493.9 197.3 495.9 199.7 511.5 199.9 523.8 201.7 535.6 206.1 540.0 205.8 543.7 201.5 549.0 185.9 547.7 170.8 538.8 146.1 539.1 137.8 542.5 129.0 552.4 119.2 553.2 113.8 545.8 111.6 519.5 114.3 503.3 110.2Z'] },
    B3:       { kind: 'zone', at: [465.2, 285.5], d: ['M426.5 250.3 453.1 247.5 475.1 247.4 505.3 250.8 503.0 298.4 498.6 319.1 494.9 325.2 490.6 326.0 468.6 322.7 429.2 324.9 425.9 250.6Z'] },
    B7:       { kind: 'zone', at: [537.2, 297.6], d: ['M544.3 349.8 542.5 350.4 528.7 340.7 502.9 329.1 500.5 326.6 506.1 294.0 507.9 251.7 525.5 254.6 551.1 262.2 586.0 278.3 568.9 307.7Z'] },
    B8:       { kind: 'zone', at: [591.1, 182.7], d: ['M562.8 220.0 543.9 208.5 550.1 197.8 553.2 183.3 552.2 171.8 542.0 148.0 542.5 138.0 545.9 131.3 563.4 113.8 573.7 123.1 589.4 129.5 605.1 129.1 611.4 126.7 614.2 122.6 620.3 123.9 622.1 128.3 619.1 132.7 619.7 140.6 624.5 167.7 633.5 184.0 647.2 199.1 610.0 257.7 566.8 223.1Z'] },
    CRAFT:    { kind: 'zone', at: [767.9, 446.4], d: ['M722.3 460.3 725.1 464.6 784.5 466.0 786.0 407.5 773.1 410.4 774.3 415.2 773.5 456.5 731.1 456.5Z'] },
    EASTHUB:  { kind: 'small', at: [762.5, 437.4], d: ['M741.7 451.4 756.2 432.4 763.9 411.8 773.9 414.1 773.6 454.1 743.2 454.1 741.9 452.0Z'] },
    GOLF:     { kind: 'context', at: [270.0, 289.4], d: ['M369.2 241.7 371.7 243.4 374.1 260.9 374.4 281.1 369.4 305.4 362.7 321.3 350.0 339.2 331.5 355.4 309.0 367.0 296.8 370.5 275.2 372.8 262.8 371.9 243.5 367.3 217.9 353.5 202.4 339.6 195.2 330.6 182.7 308.1 185.1 302.0 191.0 297.4 191.1 295.5 188.8 293.0 183.8 293.4 177.9 289.7 176.5 273.2 178.6 251.7 181.6 249.1 182.1 239.5 191.0 220.8 203.7 204.2 220.0 188.9 226.7 185.5 235.0 200.4 245.5 210.6 263.9 224.0 282.9 234.2 303.9 241.2 322.4 244.3 340.9 244.7 365.6 242.4Z'] },
    GOLFVIL:  { kind: 'context', at: [325.6, 179.8], d: ['M389.3 124.4 386.3 121.3 368.6 126.3 343.2 129.7 301.7 125.9 277.6 127.8 252.3 137.8 219.5 161.0 218.4 163.2 230.3 179.6 255.7 205.8 271.5 217.9 288.9 227.7 309.3 235.0 326.6 238.2 352.9 238.8 372.7 236.3 412.0 221.9 415.7 216.9 408.9 184.8 390.1 126.8Z'] },
    OPENAIR:  { kind: 'small', at: [363.9, 103.2], d: ['M372.1 106.4 373.7 105.8 371.6 95.9 363.8 97.5 364.3 99.6 362.8 99.9 361.8 98.0 354.9 99.5 355.6 109.1 359.0 110.1 369.7 107.7 369.2 105.3 371.6 104.6Z'] },
    PRIVADO:  { kind: 'zone', at: [714.3, 258.5], d: ['M740.2 195.9 738.6 193.4 736.1 193.2 723.4 203.2 705.4 210.9 692.5 213.5 679.0 213.2 641.0 277.6 651.2 283.7 674.1 292.5 701.3 300.4 708.2 299.5 713.1 302.6 743.5 304.1 769.7 302.6 773.8 301.0 776.8 296.7 777.3 288.0 773.0 266.0 765.6 250.7 749.6 228.8 742.6 207.9Z'] },
    SPINE:    { kind: 'context', at: [674.6, 168.9], d: ['M696.1 211.2 721.2 202.2 732.5 192.4 734.3 188.7 734.5 181.5 727.6 169.4 716.8 156.5 704.9 145.8 681.4 133.2 653.7 126.5 630.7 126.1 623.3 128.9 621.0 132.3 623.0 161.4 628.7 174.8 642.0 193.2 655.3 202.4 669.8 208.7 692.3 211.3Z'] },
    VG:       { kind: 'zone', at: [369.1, 339.4], d: ['M374.4 303.3 366.4 322.9 360.7 332.3 354.1 340.9 338.1 356.2 342.8 364.1 354.2 373.8 358.3 372.5 372.7 354.7 394.1 338.9 389.5 319.4 390.3 306.9Z','M377.5 290.3 374.4 303.3 390.3 306.9 402.8 274.5 400.4 257.5 395.5 259.7 378.9 268.2 378.1 286.0Z','M394.1 338.9 420.1 328.2 424.0 325.0 425.2 297.8 409.3 297.0 396.3 292.3 392.3 300.3 389.3 313.0 392.9 336.2Z','M396.3 292.3 409.3 297.0 425.2 297.8 421.4 251.2 400.4 257.5 402.8 274.5 398.8 287.2Z','M374.2 415.0 394.3 448.9 432.3 449.4 430.3 441.4 415.9 424.6 410.0 415.3 403.5 399.2Z'] }
  };

  /** Zone ids big enough to draw and label on the map. */
  function drawable() {
    return Object.keys(SHAPES).filter(function (k) { return SHAPES[k].kind === 'zone'; });
  }

  /** Real places we hold an outline for, but too small to label at this
      size -- the commercial pockets. They filter from a chip instead. */
  function tooSmall() {
    return Object.keys(SHAPES).filter(function (k) { return SHAPES[k].kind === 'small'; });
  }

  function get(id) { return SHAPES[id] || null; }

  return { BOX: BOX, SHAPES: SHAPES, drawable: drawable, tooSmall: tooSmall, get: get };
})();
