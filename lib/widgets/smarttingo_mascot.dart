import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';

/// Animated, reactive vector mascot built from Smarttingo's layered SVG paths.
///
/// Features:
/// - Smooth cursor / pointer pupil tracking clamped inside each eye socket
/// - Natural blink cycle every 4 seconds
/// - Subtle organic breathing float
/// - Staggered tentacle sway on hover
/// - Celebratory bounce & pulse when [celebrateTrigger] increments (or on tap)
class SmarttingoMascot extends StatefulWidget {
  final double size;
  final Color? color;
  final int celebrateTrigger;
  final bool enableTracking;

  const SmarttingoMascot({
    super.key,
    this.size = 64,
    this.color,
    this.celebrateTrigger = 0,
    this.enableTracking = true,
  });

  @override
  State<SmarttingoMascot> createState() => _SmarttingoMascotState();
}

class _SmarttingoMascotState extends State<SmarttingoMascot>
    with TickerProviderStateMixin {
  late final AnimationController _breathController;
  late final AnimationController _swayController;
  late final AnimationController _blinkController;
  late final AnimationController _celebrateController;
  late final AnimationController _eyeController;

  Timer? _blinkTimer;
  Timer? _idleResetTimer;
  bool _isHovered = false;

  Offset _eyeCurrent = Offset.zero;
  Offset _eyeFrom = Offset.zero;
  Offset _eyeTarget = Offset.zero;

  static bool get _isTestBinding =>
      WidgetsBinding.instance.runtimeType.toString().contains('Test');

  @override
  void initState() {
    super.initState();

    _breathController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 3800),
    );

    _swayController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1150),
    );

    _blinkController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 160),
    );

    _celebrateController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 680),
    );

    _eyeController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 200),
    )..addListener(() {
        final t = Curves.easeOutCubic.transform(_eyeController.value);
        _eyeCurrent = Offset.lerp(_eyeFrom, _eyeTarget, t) ?? _eyeTarget;
      });

    if (!_isTestBinding) {
      _breathController.repeat();
      _blinkTimer = Timer.periodic(const Duration(seconds: 4), (_) {
        if (!mounted) return;
        _triggerBlink();
      });
    }
  }

  @override
  void didUpdateWidget(covariant SmarttingoMascot oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.celebrateTrigger != oldWidget.celebrateTrigger &&
        widget.celebrateTrigger > 0) {
      _triggerCelebrate();
    }
  }

  @override
  void dispose() {
    _blinkTimer?.cancel();
    _idleResetTimer?.cancel();
    _breathController.dispose();
    _swayController.dispose();
    _blinkController.dispose();
    _celebrateController.dispose();
    _eyeController.dispose();
    super.dispose();
  }

  Future<void> _triggerBlink() async {
    if (!mounted) return;
    await _blinkController.forward(from: 0);
    if (mounted) {
      await _blinkController.reverse();
    }
  }

  void _triggerCelebrate() {
    if (!mounted) return;
    _celebrateController.forward(from: 0);
  }

  void _updateEyeTarget(Offset localPos) {
    if (!widget.enableTracking) return;
    const maxTravel = 15.5;
    final center = Offset(widget.size / 2, widget.size * 0.37);
    final delta = localPos - center;
    final dist = delta.distance;

    final Offset nextTarget;
    if (dist < 1.0) {
      nextTarget = Offset.zero;
    } else {
      final factor = (dist / (widget.size * 0.9)).clamp(0.0, 1.0);
      final dir = delta / dist;
      nextTarget = dir * (maxTravel * factor);
    }

    _eyeFrom = _eyeCurrent;
    _eyeTarget = nextTarget;
    _eyeController.forward(from: 0);

    _idleResetTimer?.cancel();
    if (!_isTestBinding) {
      _idleResetTimer = Timer(const Duration(milliseconds: 4200), _resetEyes);
    }
  }

  void _resetEyes() {
    if (!mounted) return;
    _eyeFrom = _eyeCurrent;
    _eyeTarget = Offset.zero;
    _eyeController.forward(from: 0);
  }

  void _setHovered(bool hovered) {
    if (_isHovered == hovered) return;
    setState(() => _isHovered = hovered);
    if (!_isTestBinding) {
      if (hovered) {
        _swayController.repeat();
      } else {
        _swayController.stop();
        _swayController.animateTo(0, duration: const Duration(milliseconds: 220));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final reduceMotion =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    final fillColor = widget.color ?? Theme.of(context).colorScheme.primary;

    return MouseRegion(
      cursor: SystemMouseCursors.click,
      onEnter: (_) => _setHovered(true),
      onHover: (e) => _updateEyeTarget(e.localPosition),
      onExit: (_) {
        _setHovered(false);
        _resetEyes();
      },
      child: Listener(
        onPointerDown: (e) => _updateEyeTarget(e.localPosition),
        onPointerMove: (e) => _updateEyeTarget(e.localPosition),
        child: GestureDetector(
          onTap: _triggerCelebrate,
          child: SizedBox(
            width: widget.size,
            height: widget.size,
            child: AnimatedBuilder(
              animation: Listenable.merge([
                _breathController,
                _swayController,
                _blinkController,
                _celebrateController,
                _eyeController,
              ]),
              builder: (context, _) {
                return CustomPaint(
                  size: Size(widget.size, widget.size),
                  painter: _MascotPainter(
                    color: fillColor,
                    breathPhase: reduceMotion ? 0.0 : _breathController.value,
                    swayPhase: reduceMotion ? 0.0 : _swayController.value,
                    isHovered: _isHovered && !reduceMotion,
                    blinkProgress: reduceMotion ? 0.0 : _blinkController.value,
                    celebrateProgress:
                        reduceMotion ? 0.0 : _celebrateController.value,
                    eyeOffset: reduceMotion ? Offset.zero : _eyeCurrent,
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

class _MascotPainter extends CustomPainter {
  final Color color;
  final double breathPhase;
  final double swayPhase;
  final bool isHovered;
  final double blinkProgress;
  final double celebrateProgress;
  final Offset eyeOffset;

  _MascotPainter({
    required this.color,
    required this.breathPhase,
    required this.swayPhase,
    required this.isHovered,
    required this.blinkProgress,
    required this.celebrateProgress,
    required this.eyeOffset,
  });

  static final Path _pCrown = _parseSvgPath('M414 132C447.1 131.9 477.2 144.6 505.5 170.5L512.1 176.5L518.3 170.9C533 157.5 547.7 147.9 563.5 141.3C583.1 133 608.7 130.1 629.5 133.7C645.2 136.5 666.3 144.1 679 151.7C703.9 166.5 722.8 191.1 733.9 223C737.7 234 738.5 237.6 740.2 249C743.7 272 742.6 302.3 738.3 301.8C736.9 301.6 736.3 300.6 733.6 292.5C727.4 274.6 715.4 255.2 701 239.7C674.8 211.6 642.8 199.6 609 205.3C587.5 208.9 571.1 215.7 554.7 227.9C539.5 239.2 525.6 253.2 516.4 266.5C513 271.4 512.7 271.7 511.7 271C511.3 270.7 509 268 506.7 265C497.9 253.2 490 245 478.7 235.4C462.5 221.6 449.3 214.2 432.5 209.3C417.3 204.8 407.9 203.5 395 204C379.2 204.5 360.8 210.5 347.5 219.4C328.2 232.3 311 251.5 298.7 274C294.6 281.4 293.1 285 290.1 294C288.9 297.6 287.5 300.9 287 301.5C282 306.5 280.1 275.9 283.8 250.5C285.8 236.7 287.6 229.9 292.6 217C305.4 184.6 326.7 160.4 354.5 146.8C372.5 138 396.5 132 414 132Z');
  static final Path _pHead = _parseSvgPath('M411 226.2C427.4 228.7 441.2 234.1 457 244.1C465.7 249.6 471.1 254.1 479 262.5C486.5 270.5 490.4 275.7 501.5 292.6L512.1 308.6L522.8 292.6C541.7 264.4 551.1 254.4 570 242.6C613.9 215.3 660.2 220.3 694.7 256.2C701.9 263.6 707.7 271.8 713.8 283C724.8 303.4 729.6 326 728.7 353.6L728.5 359.7L731.1 357.1C737 351.4 740.8 346 746.8 335C749 330.9 751.3 326.4 751.8 325C753.2 321.5 756.6 310.2 757.5 306C758.7 300.8 759.6 299.4 761.2 300.4C764.6 302.5 771.1 310 775.8 317C791.2 340.2 794.2 382.3 782.8 416.5C774.7 441 766.3 455.2 744.7 481C737.2 490 721.7 506.5 719.1 508.4C718.3 508.9 715.9 507.6 712.2 504.8C704.8 499.1 692.7 491.8 686.5 489.2C679.7 486.4 668.7 483.3 661.5 482.2C604.9 473 549.5 496.6 519.6 542.5C514.4 550.5 512.2 552.9 511.2 552C510.8 551.6 508.8 548.7 506.6 545.4C491.8 522.8 477.1 509.1 455 497.2C442.6 490.5 425.7 484.6 412.5 482.3C398.8 479.9 378.3 479.9 363.5 482.2C344.8 485.1 326.4 493.1 312.5 504.5C310.3 506.2 308 508 307.3 508.3C305.9 509 304.3 507.9 298.2 501.7C274.3 477.4 255.5 451.7 247.1 432C232.8 398.2 230.7 362 241.1 332C243.4 325.5 245.1 322.2 249.7 315.5C253.4 310.2 260.7 301.8 262.8 300.4C264.8 299 265.7 300.7 268.1 310C271.1 322.3 273.9 329.3 279.3 338.5C284 346.6 286 349.3 291 354.4L295.8 359.4L295.5 351.4C294.6 329.6 297.9 311 306.2 292C317.3 266.8 336.6 245.6 358.5 234.6C366.1 230.8 377.7 227.3 386.5 226C395.6 224.8 401.8 224.8 411 226.2ZM636.5 288.4C612.1 288.9 589.4 301.2 573.4 322.6C556.7 345 553.3 377.7 564.9 404C569.7 414.7 578.2 425.6 587 432.3C608.2 448.3 628.7 454.3 652.5 451.5C657.8 450.8 669.9 447.6 674 445.8C704.7 431.9 725.1 398.2 721.4 367.5C719.6 352.6 711.6 333.8 702.3 322.5C696.2 315 682.5 303.2 674 298.1C664.6 292.4 648.1 288.2 636.5 288.4ZM387 288.4C379.9 288.5 370 290.1 363.5 292.2C343.9 298.6 319.4 320.6 311.3 339C304.3 354.9 301.1 371 302.7 382.5C306.9 413.9 332.8 442.8 363 449.7C384 454.5 403.8 452 422 442.3C427.5 439.4 438.4 431.6 442.7 427.5C454.1 416.5 462.8 400 465.2 384.5C465.8 380.9 466.2 368.8 465.9 364C465 349.6 458.9 333.5 449.8 321.5C442.1 311.3 431 301.8 420.5 296.3C411.3 291.5 397.7 288.4 387 288.4Z');
  static final Path _pLowerBase = _parseSvgPath('M434 510.2C447.8 515.6 460.9 524 472.6 534.9C480.8 542.4 483.9 546.1 490.8 556C499.3 568.2 507.2 584.3 510.5 596C510.9 597.4 511.5 599.1 511.8 599.9C512.2 600.7 513.7 597.8 515.3 592.9C525.1 563.6 539.2 543.7 562.5 526.3C581.3 512.2 601.4 504.6 625 502.4C657.3 499.4 685.7 508 708 527.4C723.8 541.2 733.6 553.5 744.9 574C753.2 589.1 755.5 594.7 758.7 608C763.9 629.2 763.7 647.9 757.8 669C754.9 679.4 746.8 694.3 738.7 704C729.5 715.2 714 726.6 700 732.7C665.2 747.9 628.8 729.6 627.2 696C627.1 694.1 627.2 689.4 627.5 685.5C628.1 676.1 628 671.8 627 669.7C625.3 666.3 619.1 670.3 614.7 677.5C607.2 690.1 607.8 710.9 616.3 726C631.6 753.2 660.1 765.9 695.5 761.3C702.2 760.5 714.8 757 731 751.5C739.5 748.6 749.9 745.5 754 744.7C774 740.5 790.7 743.6 805.5 754.2C811.9 758.8 817.9 766.8 819.4 772.5C821.4 780.8 818 789.2 808.6 798.7C803.2 804.3 800.5 805.9 793.5 807.8C785.7 809.9 780.8 809.4 764.5 804.6C755 801.8 752.4 801.3 744.5 800.9C728.3 800 718 801.8 700 808.9C681.4 816.3 661.6 821.4 649.5 822C634.4 822.7 619.9 820.6 603.5 815.2C567.9 803.5 544.9 782.1 525.4 742.5C521.5 734.6 517.1 720.7 513.4 704.6C512.2 699.6 511.3 697.4 511 698.6C510.7 699.6 510 702.5 509.6 705C506.1 725.2 496.9 748.2 484.8 767C468.5 792.2 447.3 808.3 419 816.9C398.1 823.2 378.3 823.8 355.5 818.8C345.8 816.6 340.8 815.1 322.5 808.5C306.4 802.7 301.8 801.6 290.5 800.9C278.4 800.2 272.1 801.1 254.5 806C249 807.5 242.7 808.8 240.5 808.8C225.5 808.8 215.8 802.5 207.1 787C201.5 777 204.2 767.5 215.6 757.4C226.5 747.6 239.2 743 255 743.2C268 743.3 274.7 744.8 295 751.9C315.2 759 328.3 762 340.5 762.2C369.4 762.6 392.4 751.1 405.7 729.5C417.1 711.2 417.9 690.1 407.8 675.5C405.5 672.1 401.2 668.4 399.1 668C396.8 667.6 395.6 673.4 396.5 680C397.3 684.8 397.6 693.6 397.3 697C395.7 711.9 387.8 724.6 376 731.4C372.9 733.2 363.5 736.5 359.5 737.3C329.4 743.1 291.1 719.8 272.7 684.5C267.7 674.9 266.4 671.1 264.2 660.5C261.8 648.8 261.2 631.3 262.8 620C268.4 580.4 300.7 533 335 514.3C356 502.8 385.6 498.9 412.5 504.1C417.8 505.2 429.9 508.6 434 510.2ZM386 550C379.6 550.4 376.9 550.9 371.6 552.4C369.4 553 368 553.8 368.6 554.1C369.1 554.4 373.1 555.2 377.5 555.9C398.6 559.4 415.7 568.4 430.1 583.7C437.1 591.1 447.4 608.9 451.3 620C453.3 626 456.9 639 457.1 641.5C457.7 647.5 455.6 647.6 452.3 641.9C424.9 594.2 375.1 576.3 338.5 600.9C332.6 604.8 328.9 608.5 323.3 616C314.8 627.5 312.2 635.4 312.3 650C312.4 662.7 314.5 670.3 320.7 680C325.2 687.1 326.5 688.8 331 693C341 702.5 352 707.1 362.5 706.1C365.9 705.7 368 704.6 367.3 703.3C367.1 702.9 364.1 700.3 360.7 697.7C353.1 691.8 347.3 685.9 343.1 680C324.2 652.8 332.8 620.6 361 613.7C372.5 610.9 394.1 613.9 405.5 620C410.6 622.8 421 630.5 425.3 634.8C439.5 648.9 447.6 663.8 450.7 682C455.7 710.5 446.7 740.3 426.7 762C421.3 767.8 418.9 769.8 411 774.9C405.9 778.1 405 779 407 778.9C412.2 778.6 420.2 776 427.5 772.3C451.3 760.1 470.5 731.5 479.3 695C484.8 672.1 484.4 642.3 478.4 621.5C469.3 590.4 446.5 565 418.5 554.8C406.9 550.6 398 549.3 386 550ZM633.5 550.4C620.1 550.5 609.7 553.2 596.5 559.8C586 565.2 579.7 569.7 572.6 577C549.1 601.2 539.6 631.1 542 673C542.4 680.7 543 684.2 545.3 694.5C552.2 724.6 565 747 584.8 763.6C594.1 771.4 602.6 775.4 615 777.9L620.5 779L613.5 774.4C605.7 769.3 601.9 766.3 597.3 761.7C580.8 745.1 571.2 721.7 571.2 698C571.2 676.6 578 658.4 592.3 641.5C605.6 625.8 617.7 618.2 636 613.8C651 610.2 660.3 610.7 670.5 615.7C694.1 627 698.2 657.6 679.6 682.5C675.4 688.1 673.5 689.9 664.6 697C660.3 700.4 656.9 703.5 657.1 704C657.7 705.2 660.8 705.6 666 705.2C684.2 703.7 702.5 687.5 709.2 667C713.2 655 712.3 637 707.3 626.5C702.6 616.6 693.6 606.5 684 600.2C660.5 584.9 628.1 588.3 601 608.9C595.9 612.8 588.5 619.5 585.4 623.1C582.3 626.5 573.6 639.7 570.6 645.3C569.1 648.1 567.4 650 566.6 649.8C564.8 649.4 564.9 648.3 567.3 638C572 617.6 581.3 598.3 592.7 585.2C607.7 568 628.6 557.7 654.5 554.7L659.4 554.2L653.5 552.7C646.4 550.9 641.5 550.3 633.5 550.4Z');

  static final Path _pTentacleTopL = _parseSvgPath('M264 216.5C268.8 215.7 272.4 215.8 273.1 216.7C273.4 217.2 272.7 221.3 271.4 226C267.2 241.8 265.2 252.8 263.6 269C262.7 278 262.5 278.4 257 281.1C237.8 290.8 222.8 315.8 216.8 348C214.7 359.2 214.4 362.6 214.2 375.5C214.2 381.6 214.6 390.7 215.2 395.9C215.7 401 215.8 405.3 215.3 405.3C212 405.9 196.6 395 188.8 386.5C182.5 379.7 179.4 372.8 175.7 357.5C167.3 323.2 169.7 295.8 183.3 271C192.3 254.6 209.7 237.7 226.5 229.1C236.6 224 253.9 218.1 264 216.5Z');
  static final Path _pTentacleMidL = _parseSvgPath('M142.1 332.8C152.3 330.7 157.1 334 156.1 342.5C156 343.6 154.8 349.2 153.5 355C149.4 373.2 149.2 378.7 152.3 384.5C154 387.8 156.3 389.6 162.5 392.5C188.1 404.5 210.5 425.1 240.3 464C257.9 487 283 524.4 283.9 529C284.4 531.3 284.1 531.9 275.6 544C267 556.3 263.1 562.6 257.9 573C254.1 580.7 253.3 581.7 252.2 581C251.7 580.7 249.4 577.6 247.1 574C235.9 557 227.6 549.8 182.5 518C117.4 472.1 99.3 451.7 94.1 418.5C90 392 96.1 370.4 112.8 352.5C120.9 344 135.3 334.3 142.1 332.8Z');
  static final Path _pTentacleOuterL = _parseSvgPath('M87.9 489.4C98 487.3 105.7 487.7 113 490.8C116.1 492.1 150.9 517.2 158.7 523.8C163.9 528.2 163.7 529.7 158 530.1C145.3 530.9 123.8 538.6 112.1 546.5C88.1 562.7 75.7 596 84.2 621.5C91.4 643.1 110 657.2 131 656.8C149.1 656.4 167.3 647.1 175.3 634C180.3 625.9 178 617.4 169.5 612.3C165.8 610.1 161.4 610.1 157.3 612.3C153.1 614.6 151.5 617 151.1 622C150.6 628 148.8 630.7 144 632.8C139.6 634.7 134.1 635.5 128.5 635.1C105 633.2 94.3 601.9 109.2 578.5C123.6 555.9 158.2 545.2 188 554.2C192.3 555.5 204.3 561.5 209 564.8C210.9 566.1 214.6 569 217.1 571.3C239.4 591.7 245.9 614.9 236.9 641C232.4 653.9 227.9 660.2 219 666.1C217.6 667 211.6 669.9 205.5 672.6C191.6 678.7 188.1 680.5 173.5 689.4C157.1 699.4 147.5 704.6 141 706.9C124.6 712.8 101.4 711.8 82.5 704.3C43.6 688.9 19.7 653.8 15.7 606C14.3 589.4 17.5 567.5 23.7 551.5C33.9 524.9 46.5 508.9 65.5 498.2C73 494 81 490.9 87.9 489.4Z');
  static final Path _pTentacleBottomL = _parseSvgPath('M252.5 688.9C255.2 689.2 256.3 690.4 262.3 699.3C267.3 706.7 276.6 718.8 281.5 724C284 726.7 284.8 729.1 283.4 729.5C282.9 729.7 280.5 729.2 278 728.5C256 722 233.5 723.7 215.5 733.4C199.1 742.2 189.5 754.1 186.2 769.5C182.4 787.6 188.5 803.9 204.1 817.5C212.4 824.7 220.8 828.1 233.5 829.5C245.7 830.7 254.4 829.7 270.5 824.9C280.9 821.8 287.1 821 294.5 821.8C300 822.3 308.6 824.5 311.2 826C312.7 826.9 312.8 827.2 311.4 829.7C309.7 832.8 300.2 844.9 295.8 849.5C280.9 865.4 262.2 871.9 234 871C202.6 870 175.5 858.1 154.4 835.8C132.5 812.9 122.1 781.6 126.7 752.5C127.8 745.4 130.4 737.4 132.1 735.6C133.3 734.3 134.5 736.2 137.1 744C139.9 752.2 141.5 755.7 146.9 765C151.6 773 153.3 775.3 153.9 774.2C154.1 773.8 154.4 770.4 154.7 766.5C156.1 747.2 164 726.9 175.3 714C181.1 707.4 189.4 700.5 198 695.1C205.8 690.2 207.4 689.5 212.5 688.5C215.8 687.9 245.9 688.2 252.5 688.9Z');

  static final Path _pTentacleTopR = _parseSvgPath('M751.2 218.2C751.2 216.1 751.6 215.8 754.8 216C762.4 216.3 777.6 220.3 788.5 224.7C823 238.9 847.3 269.8 852.3 306C853 311.1 853.4 323.3 853.1 330C852.3 345.3 845.7 371.2 840.5 380C836.8 386.1 825.5 396.4 816.5 401.8C810.5 405.5 808.8 406.1 808.5 404.6C808.3 404 808.6 399.2 809.1 394C810 384.8 810 369.1 809.2 360C808 346.8 803 327.5 798.1 317C789.8 299.2 780.6 288.5 767.2 280.9C764.8 279.6 762.4 278.1 762 277.5C761.5 277 760.8 272.9 760.4 268.5C759.1 253.3 756.5 238.9 753 226.5C752 223.2 751.2 219.4 751.2 218.2Z');
  static final Path _pTentacleMidR = _parseSvgPath('M872.9 333C879.2 330.6 886.4 333 898 341.3C909 349.3 914.6 355.2 921.7 366.5C938 392.5 933.6 433.2 911.6 460.3C899.6 475.1 876.1 494.4 835.5 522.6C815.2 536.7 799.6 548.4 793.5 554.2C787.3 560.2 779.2 570 775.6 576.3C773.1 580.6 772.2 581.5 771.1 581C770.6 580.7 767.4 575.3 763.9 569C760.5 562.7 754 552.1 749.4 545.5C740.2 532.1 739.3 530.5 739.9 528.8C740.2 528.1 744.1 521.7 748.7 514.5C778.6 467.7 806.1 433.8 831.5 412.3C842.1 403.3 848 399.4 860 393.5C872 387.6 873.7 385.3 873.9 374.5C874 368.5 873.6 366.3 870.6 354C867.7 342.1 867.4 338.9 868.6 336.5C869.3 335.2 871.3 333.6 872.9 333Z');
  static final Path _pTentacleOuterR = _parseSvgPath('M914.4 489.8C924.9 486.4 940.5 488.6 953.5 495.3C969.9 503.7 978.6 511.4 987.7 525.6C1004 551 1011.5 583.8 1007.7 613.5C1001.8 660.1 975 694.5 935 706.7C927 709.1 924.2 709.7 916 710.3C895.5 712 881.4 708.2 860.5 695.1C844.8 685.3 828.5 676.5 814 670C809.9 668.2 805.8 666.2 805 665.7C801.9 663.7 797.4 659.8 795.3 657.2C788.9 649.1 783.1 631.3 783.2 620C783.5 588.5 811.2 558.6 846 552.1C874.4 546.8 905.9 559.9 916.8 581.5C923.1 594 923.5 609.8 917.6 620.5C910.8 632.8 898.5 637.7 883.5 633.8C876.3 632 874.1 629.8 873.4 623.8C872.7 617.8 870.7 614.4 866.5 612.2C862.1 609.9 857.2 610.4 853 613.7C845.9 619.2 844.3 624.6 847.9 631.5C854.3 643.8 866.4 652 884 655.8C910.9 661.6 935.2 644.5 941.9 615C942.4 612.5 942.8 607.8 942.8 604.5C942.7 583.7 932.3 562.1 916.5 549.6C910.9 545.1 897.1 537.8 889.5 535.2C884.8 533.6 869.9 530.3 865.7 529.9C863.4 529.7 861.8 529 861.7 528.3C861.6 527.5 871.2 519.6 883 510.6C905.7 493.5 908.2 491.8 914.4 489.8Z');
  static final Path _pTentacleBottomR = _parseSvgPath('M788.7 688.4C808.1 687.8 811.2 687.8 814.5 688.6C816.8 689.2 826 694.1 830.5 697.2C834.5 699.9 845.8 710.1 849.5 714.3C861.2 727.7 867.6 744.7 869.3 767.1L870 775.8L872.8 772.1C878.4 765 883.1 755.6 887 744C888.2 740.4 889.6 736.9 890.1 736.1C893.2 731.1 899 751.2 898.8 766.5C898.8 774.7 897 785 893.9 795C889.3 809.6 883.9 819.5 873.9 831.5C867.5 839.2 866 840.6 857.5 847.3C840.3 861 825.6 867.1 803 869.9C776.1 873.3 751.7 868.3 736 856.2C730.5 852 728.6 850.1 722.3 842.5C715.9 834.9 711.4 828.1 712.2 827.2C714 825 723.9 822.4 732 822C740.5 821.5 744.8 822.1 758.5 825.9C771.7 829.5 774.3 829.9 782.5 829.9C803.1 829.8 818.1 822.9 829.2 808.5C838 797.1 841 781.2 837.3 766.5C834.6 755.9 830.7 749.9 822 742.3C802.4 725.3 775.4 720.4 746 728.4C743.5 729.1 741.2 729.4 740.9 729.1C739.9 728.3 740.3 727.7 749.5 716C754 710.2 758.9 703.7 760.5 701.5C762 699.3 764.7 695.6 766.6 693.2L770 689L788.7 688.4Z');

  static final Path _pEyeL = _parseSvgPath('M378.5 312.6C396.8 310.9 410.8 315.4 423.7 326.8C430.9 333.3 435 339.2 439.2 349.5C442.2 356.8 442.8 359 443.3 366C445.9 403.4 416.1 432.5 378.5 429.4C367.7 428.5 357 424.1 348 416.8C319.9 394.3 318.6 351.6 345.1 327.3C348.9 323.9 356.1 319.5 362.5 316.7C369.8 313.6 371 313.3 378.5 312.6Z');
  static final Path _pEyeR = _parseSvgPath('M631 312.7C639.6 311.6 649 312.2 656 314.1C678.7 320.5 695.1 340.5 697.5 364.5C698.5 374.5 698 379 694.9 389C691.5 400.2 687.7 406.4 678.9 414.7C664 428.9 637.9 433.6 618 425.8C616.6 425.3 612.8 423.2 609.5 421.3C585.8 407.2 574.8 377.9 583.7 352.5C588.8 337.7 597.7 327.1 611.5 319.3C617.3 316 624.6 313.5 631 312.7Z');

  static final Path _clipLeft = Path()
    ..addOval(Rect.fromCircle(center: const Offset(383.6, 371.4), radius: 76));
  static final Path _clipRight = Path()
    ..addOval(Rect.fromCircle(center: const Offset(639.2, 371.2), radius: 76));

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.fill
      ..isAntiAlias = true;

    final double uniformScale = size.width / 1024.0;
    canvas.save();
    canvas.scale(uniformScale, uniformScale);

    // Subtle organic breathing float
    final double breathSine = math.sin(breathPhase * 2 * math.pi);
    double translateY = breathSine * -8.0;
    double scaleX = 1.0 + breathSine * 0.014;
    double scaleY = 1.0 - breathSine * 0.01;

    // Celebratory pulse/bounce overlay
    if (celebrateProgress > 0 && celebrateProgress < 1) {
      final double jump = math.sin(celebrateProgress * math.pi);
      final double elastic =
          math.sin(celebrateProgress * 3 * math.pi) * (1.0 - celebrateProgress);
      translateY -= jump * 62.0;
      scaleX += elastic * 0.14;
      scaleY -= elastic * 0.10;
    }

    canvas.translate(512, 512 + translateY);
    canvas.scale(scaleX, scaleY);
    canvas.translate(-512, -512);

    // Core head & base
    canvas.drawPath(_pCrown, paint);
    canvas.drawPath(_pHead, paint);
    canvas.drawPath(_pLowerBase, paint);

    // Tentacles (gentle staggered sway on hover)
    _drawSwayPath(canvas, _pTentacleTopL, const Offset(272, 320), -1, 0.0, paint);
    _drawSwayPath(canvas, _pTentacleMidL, const Offset(280, 440), -1, 0.15, paint);
    _drawSwayPath(canvas, _pTentacleOuterL, const Offset(240, 580), -1, 0.30, paint);
    _drawSwayPath(canvas, _pTentacleBottomL, const Offset(310, 740), -1, 0.45, paint);

    _drawSwayPath(canvas, _pTentacleTopR, const Offset(752, 320), 1, 0.0, paint);
    _drawSwayPath(canvas, _pTentacleMidR, const Offset(744, 440), 1, 0.15, paint);
    _drawSwayPath(canvas, _pTentacleOuterR, const Offset(784, 580), 1, 0.30, paint);
    _drawSwayPath(canvas, _pTentacleBottomR, const Offset(712, 740), 1, 0.45, paint);

    // Blink scale (1.0 open -> 0.08 closed)
    final double eyeScaleY = 1.0 - (blinkProgress * 0.92);

    // Left Eye (tracked + clipped to socket)
    canvas.save();
    canvas.clipPath(_clipLeft);
    canvas.translate(eyeOffset.dx, eyeOffset.dy);
    canvas.translate(383.6, 371.4);
    canvas.scale(1.0, eyeScaleY);
    canvas.translate(-383.6, -371.4);
    canvas.drawPath(_pEyeL, paint);
    canvas.restore();

    // Right Eye (tracked + clipped to socket)
    canvas.save();
    canvas.clipPath(_clipRight);
    canvas.translate(eyeOffset.dx, eyeOffset.dy);
    canvas.translate(639.2, 371.2);
    canvas.scale(1.0, eyeScaleY);
    canvas.translate(-639.2, -371.2);
    canvas.drawPath(_pEyeR, paint);
    canvas.restore();

    canvas.restore();
  }

  void _drawSwayPath(
    Canvas canvas,
    Path path,
    Offset anchor,
    int sign,
    double phaseOffset,
    Paint paint,
  ) {
    if (!isHovered) {
      canvas.drawPath(path, paint);
      return;
    }
    final double angle =
        sign * (math.sin((swayPhase + phaseOffset) * 2 * math.pi) * 0.11);
    canvas.save();
    canvas.translate(anchor.dx, anchor.dy);
    canvas.rotate(angle);
    canvas.translate(-anchor.dx, -anchor.dy);
    canvas.drawPath(path, paint);
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _MascotPainter oldDelegate) {
    return oldDelegate.color != color ||
        oldDelegate.breathPhase != breathPhase ||
        oldDelegate.swayPhase != swayPhase ||
        oldDelegate.isHovered != isHovered ||
        oldDelegate.blinkProgress != blinkProgress ||
        oldDelegate.celebrateProgress != celebrateProgress ||
        oldDelegate.eyeOffset != eyeOffset;
  }
}

Path _parseSvgPath(String d) {
  final path = Path()..fillType = PathFillType.evenOdd;
  final tokenRe = RegExp(r'[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)');
  final tokens = tokenRe.allMatches(d).map((m) => m.group(0)!).toList();
  int i = 0;
  String cmd = '';
  double cx = 0, cy = 0;

  while (i < tokens.length) {
    final t = tokens[i];
    if (RegExp(r'^[A-Za-z]$').hasMatch(t)) {
      cmd = t;
      i++;
      if (cmd == 'Z' || cmd == 'z') {
        path.close();
      }
      continue;
    }

    switch (cmd) {
      case 'M':
        cx = double.parse(tokens[i++]);
        cy = double.parse(tokens[i++]);
        path.moveTo(cx, cy);
        cmd = 'L';
        break;
      case 'L':
        cx = double.parse(tokens[i++]);
        cy = double.parse(tokens[i++]);
        path.lineTo(cx, cy);
        break;
      case 'C':
        final x1 = double.parse(tokens[i++]);
        final y1 = double.parse(tokens[i++]);
        final x2 = double.parse(tokens[i++]);
        final y2 = double.parse(tokens[i++]);
        cx = double.parse(tokens[i++]);
        cy = double.parse(tokens[i++]);
        path.cubicTo(x1, y1, x2, y2, cx, cy);
        break;
      default:
        i++;
        break;
    }
  }
  return path;
}
