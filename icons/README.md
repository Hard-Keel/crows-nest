# Icons

The icon images are not kept in this repository. Put these files here before building:

- `icon-48.png` is also the Firefox add-on icon and the header of the menu and map picker, and `icon-128.png` is its large version
- `icon-16.png`, `icon-32.png`, `icon-48.png`, `icon-128.png`: the mark on its dark tile (Chrome and Edge icons, notifications)
- `toolbar/<light>-<size>.png` for each light `none`, `green`, `yellow`, `red` and each size `16`, `32`, `48`: the toolbar icon with the site's light in the corner

`tools/toolbar-icons.py` can draw the PNGs from scratch (Python 3 with Pillow):

```
python tools/toolbar-icons.py icons/toolbar icons
```
