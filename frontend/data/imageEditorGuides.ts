import type { GuideArticle } from "./guideArticles";

type PhotoGuide = { meta: GuideArticle; body: { heading: string; paragraphs?: string[]; steps?: string[] }[] };
export const IMAGE_EDITOR_GUIDE_CONTENT: Record<string, PhotoGuide> = {
  "how-to-whiten-teeth-in-a-photo": {
    meta: {
      slug: "how-to-whiten-teeth-in-a-photo", title: "How to Whiten Teeth in a Photo Online",
      description: "Use ZipDrop's photo brush to adjust yellow tones in a smile, compare the effect and export an edited picture with practical placement tips.",
      published: "2026-12-21", modified: "2026-12-21", category: "Image Tools", icon: "image", readingTime: 3,
      keywords: ["whiten teeth in photo", "photo teeth whitener"],
      cta: { href: "/image-tools/teeth-whitening", label: "Whiten teeth in a photo" },
      intro: "A warm light or a colour cast can make a smile look yellow in a photograph. ZipDrop's Teeth Whitener lets you brush a correction onto the picture and review it before downloading a new image. It edits the photo only and does not change the teeth themselves.",
      sections: ["Choose a useful source photo", "Brush and adjust the preview", "Keep the result natural", "Review and export"],
      faqs: [{ q: "Does the brush change the whole photograph?", a: "No. It treats the brushed region with colour-aware masking. Keep the stroke inside the teeth and use Erase to correct placement." }, { q: "Does whitening upload the photo?", a: "No. The whitening brush and image export run in the browser. Background removal is a separate editor action that uploads the selected image." }, { q: "Can I change intensity after brushing?", a: "Yes. Intensity and softness update uncommitted strokes. Apply Whitening records those settings; Undo can return to the earlier edit." }],
      related: [{ href: "/image-tools/editor", label: "Open the Image Editor" }, { href: "/blog/add-text-to-a-photo-online", label: "Add a caption to a photo" }],
    },
    body: [
      { heading: "Choose a useful source photo", paragraphs: [
        "Begin with the clearest version of the portrait you have. Teeth that occupy only a few pixels provide little detail to work with, so zooming into a small image cannot reveal texture that is missing from the source. Keep the original file and make your adjustment on the copy opened in the editor.",
        "Look at the lighting before painting. A warm indoor light can affect the entire face, while a shadow across the mouth can make individual teeth darker. The brush reduces yellow tones within your selection rather than rebuilding missing detail. Aim for a result that still belongs to the same photograph instead of making every tooth equally bright.",
      ] },
      { heading: "Brush and adjust the preview", steps: [
        "Open the Teeth Whitener page and choose Open Image, or drag an image into the canvas. On a phone, use More to open the Teeth Whitener controls.",
        "Choose a Brush size that stays inside the tooth edges. Its circular outline follows the image scale, so check the outline after changing zoom.",
        "Set Whitening intensity and Softness, choose Brush and make a short stroke across the area you want to adjust. The preview changes while you paint.",
        "Change intensity or softness to revise the uncommitted treatment. Use Erase over any part of the painted region that should receive less correction, then compare Before / After.",
      ], paragraphs: [
        "Brush size controls the diameter of the painted area in image pixels. A small brush helps around corners of the mouth, while a wider one covers the middle of the smile. Softness feathers the outer edge of the brush. Begin with a short stroke so that you can judge the correction before treating more of the picture.",
      ] },
      { heading: "Keep the result natural", paragraphs: [
        "The correction combines yellow-tone reduction, controlled desaturation and a luminance increase. It does not lay an opaque white colour over the photograph. Colour-aware masking reduces changes to red-dominant areas, and darker pixels receive less treatment. Those checks are aids for a manually positioned brush; they are not automatic tooth recognition.",
        "Keep the outline away from lips, gums and skin. If a stroke crosses an edge, select Erase and work back over the unwanted part. Use a softer brush when a correction has a conspicuous border. Preserve shadows between teeth and the brighter highlights already present in the photo; a uniformly bright strip usually looks less convincing.",
        "Use Before / After more than once, including at a smaller viewing size. An edit that looks subtle when enlarged may stand out in a portrait viewed as a whole. If the effect looks too strong, reduce intensity before applying it. Reset Whitening removes the whitening strokes without clearing unrelated objects or adjustments.",
      ] },
      { heading: "Review and export", paragraphs: [
        "Choose Apply Whitening when the treatment looks right. This records the current treatment settings in the editor's history and keeps the processed result in the image export. Undo and Redo let you revisit applied work. Before downloading, check both a close view of the edges and the full portrait, especially where the smile meets surrounding skin.",
        "Choose JPEG, PNG or WebP in the export controls and select Download Image. JPEG is useful for a conventional photograph, while PNG retains transparency where the source and other edits provide it. Animated input is exported as a still picture. Open the downloaded file and compare it with the original before using it elsewhere.",
        "Whitening and downloading use the browser canvas. The separate Background Remover action sends the selected source image to the server, so treat that as a different operation. Keep the editor open until you have checked the downloaded result; the original file on your device is not overwritten by the brush.",
      ] },
    ],
  },
  "add-text-to-a-photo-online": {
    meta: {
      slug: "add-text-to-a-photo-online", title: "How to Add Text to a Photo Online",
      description: "Add a caption or label with ZipDrop's image editor. Learn how to place, resize and colour text, check readability and export the finished photo.",
      published: "2026-12-21", modified: "2026-12-21", category: "Image Tools", icon: "image", readingTime: 3,
      keywords: ["add text to photo", "add caption to image"],
      cta: { href: "/image-tools/add-text", label: "Add text to an image" },
      intro: "Add a short caption or label by placing a text object over a photograph. ZipDrop lets you choose its colour, position, scale and rotation, then download the composed image. Start with a short phrase and review it at the size your audience will actually see.",
      sections: ["Prepare the photo and caption", "Add and position your text", "Choose readable placement", "Check the exported picture"],
      faqs: [{ q: "Can I change the font in the Text panel?", a: "The current Text panel has text entry and colour controls, not a font-family selector. Use the Scale control to adjust the caption's displayed size." }, { q: "Can I change an added caption's wording?", a: "Remove the old text object and add the revised caption. The existing object controls handle position, scale and rotation." }, { q: "Is the text editable in the downloaded image?", a: "No. JPEG, PNG and WebP exports contain rendered pixels, so keep the source image and the editor open if another version is needed." }],
      related: [{ href: "/image-tools/editor", label: "Open the Image Editor" }, { href: "/blog/how-to-whiten-teeth-in-a-photo", label: "Adjust a smile in a photo" }],
    },
    body: [
      { heading: "Prepare the photo and caption", paragraphs: [
        "Decide what the text needs to communicate before opening the picture. A short description, a name or a diagram label is easier to place than a paragraph. Think about whether the image will appear in a presentation, a message or a small preview: each use gives your caption a different amount of room.",
        "Use an image with enough detail for the intended output, and retain the original file. Adding a label cannot repair a blurred source. If you plan to crop or resize the picture, consider doing that first so the text can be positioned for the final composition rather than moved again after the edges change.",
      ] },
      { heading: "Add and position your text", steps: [
        "Open Add Text to Image and choose an image, or drag one onto the canvas. On mobile, open Text from the bottom toolbar.",
        "Enter the words in the Text field. Choose Text colour using a preset, the HEX field or the custom colour picker, then select Add Text.",
        "Select the new object directly on the canvas or in Added objects. Drag it into place and use the resize or rotation handle where helpful.",
        "Use Move X, Move Y, Scale and Rotate for further adjustment. Review the position, then choose an export format and Download Image.",
      ], paragraphs: [
        "Each use of Add Text creates another object. This is useful for separate labels, but pressing it repeatedly for the same caption creates overlapping copies. Select an unwanted object and remove it instead. If you want different wording, remove the existing caption and add the corrected version; changing the input field alone does not rewrite the selected object.",
        "The current Text panel does not offer a font-family menu or a numeric font-size field. Scale changes the displayed size of the object. Font-family controls shown by the separate Watermark tool do not apply to this panel, so avoid relying on a control that is not present when planning the caption.",
      ] },
      { heading: "Choose readable placement", paragraphs: [
        "Look for a quieter part of the photograph where the caption does not compete with edges, faces or small details. Leave some room around the lettering rather than pressing it against the border. A caption near an important object can explain it, but should not hide the very feature the viewer needs to see.",
        "Choose a text colour that contrasts with the area beneath it. Dark lettering often works on a light sky or wall; light lettering may work on a darker, even-toned background. Mixed bright and dark regions make any single colour harder to read. Move the object to another area before increasing its size so much that it dominates the photo.",
        "Keep rotations modest unless the angle has a purpose, such as matching a sloping diagram feature. Check the composition at the intended viewing size as well as while zoomed in. A large editor preview can make a small caption appear readable even when the final picture will be shown on a phone or inside a narrow message column.",
      ] },
      { heading: "Check the exported picture", paragraphs: [
        "Use Undo and Redo to compare recent editing choices before downloading. The object remains separate while you work in the editor, but the output image contains its rendered pixels. Do not expect a recipient to select the words as an editable layer in the exported JPEG, PNG or WebP file.",
        "Choose the format according to the destination. JPEG suits many photographs; PNG is useful for graphics and transparency already present in the composition; WebP is another available still-image export. The quality selector is available beside the format choice, though PNG encoding does not use JPEG-style quality reduction. Download and open the actual file to check the caption's edges and placement.",
        "Adding text and exporting it run in the browser. The separate Background Remover uploads the selected source image if you choose that operation. Save the result under a distinct filename and keep the original picture for later revisions. If another version is needed, return to the open editor rather than repeatedly adding text to already-exported copies.",
      ] },
    ],
  },
};

export const IMAGE_EDITOR_GUIDES = Object.values(IMAGE_EDITOR_GUIDE_CONTENT).map(guide => guide.meta);
