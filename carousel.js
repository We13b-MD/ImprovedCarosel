(function() {
  console.log('--- Stacked Card Carousel Initializing ---');

  const maxAttempts = 100;
  let attempts = 0;

  function init() {
    attempts++;
    const cards = document.querySelectorAll('.card');

    if (cards.length < 5) {
      if (attempts >= maxAttempts) {
        console.error('Carousel initialization failed: Cards not found.');
        return;
      }
      setTimeout(init, 50);
      return;
    }

    if (typeof gsap === 'undefined' || typeof Draggable === 'undefined') {
      if (attempts >= maxAttempts) {
        console.error('Carousel initialization failed: GSAP or Draggable not loaded.');
        return;
      }
      setTimeout(init, 50);
      return;
    }

    console.log('Cards and GSAP found. Setting up carousel.');
    setupCarousel(Array.from(cards));
  }

  // Start the initialization check
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function setupCarousel(cards) {
    // Define the absolute visual slots (visual center coordinates of original positions)
    // P1 (Center of Card 1): x = 95.5965 - 31 + 98 = 162.5965,   y = 120.725 + 20 + 118.79 = 259.515
    // P2 (Center of Card 2): x = 70 + 60 + 98 = 228.0,            y = 143 + 0 + 117.44 = 260.44
    // P3 (Center of Card 3): x = 49.8265 - 61 + 104.5 = 93.3265,  y = 112.845 + 20 + 121.875 = 254.72
    // P4 (Center of Card 4): x = 461.827 - 509 + 110 = 62.827,    y = -24.1544 + 152 + 124.74 = 252.5856
    // P5 (Center of Card 5): x = 428 - 271 + 98 = 255.0,          y = -89.3244 + 227 + 117.11 = 254.7856
    const slots = {
      P1: { x: 64.5965,  y: 140.725,  scale: 1.0, rotation: 0.0, zIndex: 5 }, // Front (Active)
      P2: { x: 130.0,    y: 143.0,    scale: 0.8, rotation: 0.0, zIndex: 4 }, // Right
      P3: { x: -11.1735,  y: 132.845,  scale: 0.8, rotation: 0.0, zIndex: 3 }, // Left
      P4: { x: -47.173,   y: 127.8456, scale: 0.7, rotation: 0.0, zIndex: 2 }, // Far Left
      P5: { x: 157.0,    y: 137.6756, scale: 0.7, rotation: 0.0, zIndex: 1 }  // Back/Bottom
    };

    // Sequence of slots sorted as a visual right-to-left conveyor belt
    const sequence = ['P1', 'P3', 'P4', 'P5', 'P2'];

    // Map starting slots for each GWD card ID to match their starting layout positions
    const initialMapping = {
      '1': 0, // ID "1" starts at P1 (index 0)
      '3': 1, // ID "3" starts at P3 (index 1)
      '4': 2, // ID "4" starts at P4 (index 2)
      '5': 3, // ID "5" starts at P5 (index 3)
      '2': 4  // ID "2" starts at P2 (index 4)
    };

    // Arrange cards into the current order array based on initial GWD slot assignments
    let currentOrder = new Array(5);
    cards.forEach(card => {
      const id = card.id;
      const index = initialMapping[id];
      if (index !== undefined) {
        currentOrder[index] = card;
      }
    });

    // Fallback if elements do not match GWD expected IDs
    if (currentOrder.includes(undefined)) {
      currentOrder = cards;
    }

    // Fetch Card 1's computed width and height to force identical dimensions on all cards
    const card1 = currentOrder.find(c => c.id === '1') || currentOrder[0];
    const computed1 = window.getComputedStyle(card1);
    const targetWidth = parseFloat(computed1.width) || 196;
    const targetHeight = parseFloat(computed1.height) || 237.58;

    // Capture the base left and top layout coordinates from GWD CSS
    const cardBases = new Map();
    currentOrder.forEach(card => {
      const computed = window.getComputedStyle(card);
      const left = parseFloat(computed.left) || 0;
      const top = parseFloat(computed.top) || 0;
      cardBases.set(card, { left, top });
      
      // Force all cards to match Card 1's dimensions and clear stylesheet transform rules
      gsap.set(card, {
        width: targetWidth + "px",
        height: targetHeight + "px",
        clearProps: "transform"
      });
    });

    // Helper to get slot config for a given index
    function getSlot(index) {
      return slots[sequence[index]];
    }

    // Initialize position, scale, rotation, zIndex, and transform origin relative to card layout base
    currentOrder.forEach((card, idx) => {
      const slot = getSlot(idx);
      const base = cardBases.get(card);
      gsap.set(card, {
        x: slot.x - base.left,
        y: slot.y - base.top,
        scale: slot.scale,
        rotation: slot.rotation,
        zIndex: slot.zIndex,
        transformOrigin: "center center"
      });
    });

    let draggableInstance = null;
    let isTransitioning = false;

    function updateDraggable() {
      if (draggableInstance) {
        draggableInstance[0].kill();
        draggableInstance = null;
      }

      // Cursor styles for user feedback
      currentOrder.forEach((card, idx) => {
        if (idx === 0) {
          card.style.cursor = 'grab';
        } else {
          card.style.cursor = 'pointer';
        }
      });

      const activeCard = currentOrder[0];
      const base = cardBases.get(activeCard);
      const startXOffset = getSlot(0).x - base.left;

      draggableInstance = Draggable.create(activeCard, {
        type: 'x,y',
        edgeResistance: 0.6,
        onDragStart: function() {
          if (isTransitioning) return;
          stopAutoplay(); // Stop autoplay during drag interaction
          gsap.killTweensOf(activeCard);
          gsap.set(activeCard, { zIndex: 10 }); // Pull to absolute front during drag
        },
        onDrag: function() {
          if (isTransitioning) return;
          // Keep card completely straight during drag
          gsap.set(activeCard, {
            rotation: 0
          });
        },
        onDragEnd: function() {
          if (isTransitioning) return;
          const dragX = this.x - this.startX;
          const velocityX = this.endX - this.startX;
          const swipeThreshold = 80;

          if (Math.abs(dragX) > swipeThreshold || Math.abs(velocityX) > 200) {
            const direction = dragX > 0 ? 1 : -1;
            swipeCard(direction);
          } else {
            snapBack();
          }
        }
      });
    }

    function swipeCard(direction) {
      if (isTransitioning) return;
      isTransitioning = true;

      if (draggableInstance) {
        draggableInstance[0].disable();
      }

      if (direction === -1) {
        // Swipe Left: Cycle forward (unshift pop)
        const newActive = currentOrder.pop();
        currentOrder.unshift(newActive);
      } else {
        // Swipe Right: Cycle backward (shift push)
        const newActive = currentOrder.shift();
        currentOrder.push(newActive);
      }

      // Animate all cards to their new slots
      currentOrder.forEach((card, idx) => {
        const slot = getSlot(idx);
        const base = cardBases.get(card);
        const targetX = slot.x - base.left;
        const targetY = slot.y - base.top;

        // Detect if this card is looping around the screen
        // Swipe Left: Card going to P5 (index 4) comes from P4 (index 3) - wait, sequence is P1, P2, P3, P4, P5
        // Let's check crossing: in Left swipe (unshift), the card that was at index 4 (P2) is now at index 0 (P1)
        // Actually, the card that crosses the screen is the one going from P4 (index 3) to P5 (index 4)
        const isCrossing = (direction === -1 && idx === 3) || (direction === 1 && idx === 2);

        if (isCrossing) {
          // Fade out, move instantly behind the stack, then fade back in
          gsap.to(card, {
            opacity: 0,
            scale: 0.5,
            duration: 0.25,
            ease: 'power2.in',
            onComplete: function() {
              gsap.set(card, {
                x: targetX,
                y: targetY,
                zIndex: slot.zIndex
              });
              gsap.to(card, {
                opacity: 1,
                scale: slot.scale,
                rotation: slot.rotation,
                duration: 0.35,
                ease: 'power2.out'
              });
            }
          });
        } else {
          // Smooth slide transition
          gsap.to(card, {
            x: targetX,
            y: targetY,
            scale: slot.scale,
            rotation: slot.rotation,
            duration: 0.6,
            ease: 'power2.out',
            onStart: function() {
              gsap.set(card, { zIndex: slot.zIndex });
            }
          });
        }
      });

      gsap.delayedCall(0.65, () => {
        isTransitioning = false;
        updateDraggable();
        startAutoplay(); // Resume autoplay after transition
      });
    }

    function snapBack() {
      const activeCard = currentOrder[0];
      const slot = getSlot(0);
      const base = cardBases.get(activeCard);
      gsap.to(activeCard, {
        x: slot.x - base.left,
        y: slot.y - base.top,
        rotation: slot.rotation,
        scale: slot.scale,
        duration: 0.4,
        ease: 'back.out(1.5)',
        onComplete: function() {
          if (draggableInstance) {
            draggableInstance[0].enable();
          }
          startAutoplay(); // Resume autoplay after snapback
        }
      });
    }

    // Add navigation click event listeners to card elements
    cards.forEach(card => {
      card.addEventListener('click', function(e) {
        const idx = currentOrder.indexOf(card);
        if (idx === 0 || isTransitioning) return;

        // Stop GWD custom events
        e.stopPropagation();

        stopAutoplay(); // Clear active timer immediately on manual click

        if (idx === 1 || idx === 2) {
          // Cards on the right: cycle forward (swipe left)
          swipeCard(-1);
        } else {
          // Cards on the left: cycle backward (swipe right)
          swipeCard(1);
        }
      });
    });

    let autoplayTimer = null;

    function startAutoplay() {
      stopAutoplay();
      autoplayTimer = setTimeout(() => {
        if (!isTransitioning) {
          swipeCard(-1); // Auto-advance forward (slide left)
        } else {
          startAutoplay();
        }
      }, 3000);
    }

    function stopAutoplay() {
      if (autoplayTimer) {
        clearTimeout(autoplayTimer);
        autoplayTimer = null;
      }
    }

    // Run initial draggable config and start autoplay timer
    updateDraggable();
    startAutoplay();
  }
})();
