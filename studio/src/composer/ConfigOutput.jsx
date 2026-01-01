import { useState } from 'react';

/**
 * Shows generated config code with copy button
 */
export function ConfigOutput({ shot, slots }) {
  const [copied, setCopied] = useState(false);

  function generateConfig() {
    if (!shot || !slots) return '';

    const slotsCode = Object.entries(slots)
      .map(([slotName, config], index) => {
        // Use slot1, slot2, etc. naming
        const name = `slot${index + 1}`;
        const lines = [];
        
        if (config.role) lines.push(`      role: '${config.role}'`);
        if (config.angle) lines.push(`      angle: '${config.angle}'`);
        
        if (config.position) {
          lines.push(`      position: { x: ${config.position.x.toFixed(2)}, y: ${config.position.y.toFixed(2)} }`);
        }
        
        lines.push(`      scale: ${(config.scale || 1).toFixed(1)}`);
        lines.push(`      blur: ${config.blur || 0}`);
        lines.push(`      flipX: ${config.flipX ? 'true' : 'false'}`);
        lines.push(`      layer: ${config.layer || 0}`);
        
        return `    ${name}: {\n${lines.join(',\n')},\n    }`;
      })
      .join(',\n\n');

    return `export const ${shot.id} = {
  name: '${shot.name}',
  background: '${shot.background || 'speaker-perspective'}',
  slots: {
${slotsCode}
  },
  mirrorWhenSpeakerOnRight: ${shot.mirrorWhenSpeakerOnRight ?? true},
};`;
  }

  async function handleCopy() {
    const code = generateConfig();
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  }

  const code = generateConfig();

  return (
    <div className="config-output">
      <div className="config-output-header">
        <span className="config-output-label">Generated Config</span>
        <button 
          className={`copy-btn ${copied ? 'copied' : ''}`}
          onClick={handleCopy}
        >
          {copied ? '✓ Copied!' : 'Copy Config'}
        </button>
      </div>
      <pre className="config-output-code">
        <code>{code}</code>
      </pre>
    </div>
  );
}
