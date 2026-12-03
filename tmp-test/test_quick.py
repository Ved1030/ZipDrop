import sys, json, subprocess, time, os
sys.path.insert(0, 'D:\\Projects\\ZipDrop\\backend\\compression')
from pdf_compressor import compress_pdf

input_path = r"D:\Projects\ZipDrop\tmp-test\representative\t_text_academic.pdf"
orig_size = os.path.getsize(input_path)
print(f"Original: {orig_size:,} bytes ({orig_size/1024:.1f} KB)")

for target_kb in [100, 250, 350, 500]:
    output_path = r"D:\Projects\ZipDrop\tmp-test\results\cur_text_%d.pdf" % target_kb
    target_bytes = target_kb * 1000
    t0 = time.time()
    result = compress_pdf(input_path, output_path, mode='target', level='medium',
                          target_kb=target_kb, allow_grayscale=True, allow_extreme=True)
    wall_ms = int((time.time()-t0)*1000)
    comp = result.get('compressed_size', 0)
    achieved = result.get('target_achieved', False)
    print(f"Target {target_kb}KB: out={comp:,}B ({comp/1024:.1f}KB) achieved={achieved} "
          f"method={result.get('method')} attempts={result.get('attempts')} ms={wall_ms}")
    if result.get('warning') or result.get('quality_warning'):
        print(f"  warning: {result.get('warning', result.get('quality_warning', ''))[:120]}")
