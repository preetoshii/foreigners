# Video Assets Needed

## Characters

Record against **green screen**, silent, 30-60 seconds of "speaking" motion per clip.

### Parth
| Emotion | front-34.webm | back-34.webm |
|---------|---------------|--------------|
| neutral | ☐ | ☐ |
| pleased | ☐ | ☐ |
| upset   | ☐ | ☐ |

### Preet
| Emotion | front-34.webm | back-34.webm |
|---------|---------------|--------------|
| neutral | ☐ | ☐ |
| pleased | ☐ | ☐ |
| upset   | ☐ | ☐ |

**Angles:**
- `front-34` — Facing camera (speaker angle)
- `back-34` — Back to camera (listener angle)

**Format:** WebM with alpha, 1080p

---

## Locations

### kitchen
| File | Shows |
|------|-------|
| `left.webm` | Background behind left character |
| `right.webm` | Background behind right character |

**Format:** WebM or JPG, 1920×1080

---

## File Structure

```
assets/
  characters/
    parth/states/{neutral,pleased,upset}/video/{front-34,back-34}.webm
    preet/states/{neutral,pleased,upset}/video/{front-34,back-34}.webm
  locations/
    kitchen/{left,right}.webm
```

