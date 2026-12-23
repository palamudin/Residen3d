from pathlib import Path
def pack():
 def read(x):return (Path(__file__).resolve().parent/x).read_text(encoding='utf-8')
 solar=read('vendor/solar-air.js')+'\n'+read('vendor/solar.js').split('\n',1)[1]
 return '/*\n'+read('vendor/AllWeatherJS-LICENSE.txt')+'\n*/\nconst {solarBeam,sunPosition}=(()=>{\n'+solar.replace('export ','')+'\nreturn {solarBeam,sunPosition}})();\n'+read('weather.js')+'\n'
if __name__=='__main__':print(pack())
