import React, { useEffect, useRef, useState } from 'react';
import { PenTool } from 'lucide-react';

function WelcomeBanner({ name, department, role, className = '' }) {
  const baseText = 'Welcome, glad to see you';
  // Always show just the manager's name (staff or department manager)
  const displayName = name && name.trim() ? name.trim() : '';
  const fullText = displayName ? `${baseText}, ${displayName}` : baseText;
  const [displayed, setDisplayed] = useState('');
  const [, setIndex] = useState(0);
  const [isWriting, setIsWriting] = useState(true);
  const textRef = useRef(null);
  const [penLeft, setPenLeft] = useState(0);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth < 640);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);




















  }, []);

  useEffect(() => {
    setDisplayed('');
    setIndex(0);
    setIsWriting(true);
  }, [fullText]);

  // Typing effect; re-runs when text changes or when explicitly re-triggered
  useEffect(() => {
    if (!isWriting || isMobile) return;
    let timer;
    const startTyping = () => {
      timer = setInterval(() => {
      setIndex((i) => {
        if (i >= fullText.length) {
          clearInterval(timer);
          setIsWriting(false);
          return i;
        }
        const next = i + 1;
        setDisplayed(fullText.slice(0, next));
        return next;
      });
    }, 70);
    };
    startTyping();
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [fullText, isWriting, isMobile]);

  useEffect(() => {
    if (isMobile) {
      setDisplayed(fullText);
      setIsWriting(false);
    }
  }, [isMobile, fullText]);

  // Every 1 minute, re-trigger writing animation
  useEffect(() => {
    const cycle = setInterval(() => {
      setDisplayed('');
      setIndex(0);
      setIsWriting(true);
    }, 60000);
    return () => clearInterval(cycle);
  }, []);

  useEffect(() => {
    if (textRef.current && isWriting) {
      // Use double requestAnimationFrame to ensure DOM is fully updated
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
    if (textRef.current) {
      const w = textRef.current.offsetWidth;
            // Place pen right next to the last character (add small gap)
            setPenLeft(w + 3);
          }
        });
      });
    }
  }, [displayed, isWriting]);

  return (
    <div className={`relative flex items-center ${className}`}>
      <span
        ref={textRef}
        className={`whitespace-nowrap`}
        style={{ color: '#6A715B', fontSize: isMobile ? '18px' : '28px', fontWeight: 700, fontFamily: "'Dancing Script', cursive" }}
      >
        {displayed}
      </span>
      {isWriting && !isMobile && (
        <PenTool
          className="w-5 h-5 text-gray-700 animate-pen-write"
          style={{ position: 'absolute', left: `${penLeft}px`, top: '50%', transform: 'translateY(-50%)' }}
        />
      )}
    </div>
  );
}

export default WelcomeBanner;