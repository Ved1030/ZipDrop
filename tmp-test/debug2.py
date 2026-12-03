import sys, subprocess, traceback
# Run the compressor's main inline to capture the real traceback
sys.argv = ['pdf_compressor.py', 't_corrupt.pdf', 'o11.pdf', 'target', 'medium', '100', '0', '0']
try:
    runpy = __import__('runpy')
    runpy.run_path(r'D:\Projects\ZipDrop\backend\compression\pdf_compressor.py', run_name='__main__')
except SystemExit as e:
    print('SystemExit', e.code)
except Exception:
    traceback.print_exc()
