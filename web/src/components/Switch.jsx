import { useState } from 'react';

// An on/off switch. onChange(newValue) may return a promise; if it throws, the switch flips back.
export default function Switch({ label, value, onChange }) {
    const [on, setOn] = useState(value);
    return (
        <button className="switch" type="button" role="switch" aria-label={label} aria-checked={on}
            onClick={async () => {
                const wanted = !on;
                setOn(wanted);
                try { await onChange(wanted); } catch { setOn(!wanted); }
            }} />
    );
}
