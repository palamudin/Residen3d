# The original calibration stays the fast path. A manual wheel is fitted
# against the selected road's force curves, never its own home surface.
patch('function fitment(g,m=coating.mode){return tyreKits[tyreIndex[m][+!!g]]}',use('manual.js'))
patch('constructor(){this.comHeight=cm;', 'constructor(){this.tyreChoice=this.suspensionChoice=-1;this.comHeight=cm;')
patch('kit=this.kit=fitment(gravel);', 'kit=this.kit=fitment(gravel,coating.mode,this);')
patch('this.kit||fitment(gravel)', 'this.kit||fitment(gravel,coating.mode,this)')
patch('this.kit||fitment(g)', 'this.kit||fitment(g,coating.mode,this)')
patch('tires=c.kit||fitment(g)', 'tires=c.kit||fitment(g,coating.mode,c)')
patch('const kit=fitment(gravel),index=(dir<0?2:0)+(gravel?1:0)+coating.mode*4;',
      'const kit=fitment(gravel,coating.mode,car),index=(dir<0?2:0)+(gravel?1:0)+coating.mode*4+kit.id*28;')
# Retain any manual pressure deficit that lies below the solver floor.
patch('w.pressure=max(115,kit.kPa-(old?.kPa??225)+w.pressure);','''const next=kit.kPa-(old?.kPa??225)+w.pressure-(w.heldLoss||0);
          w.pressure=max(115,next);
          w.heldLoss=max(0,115-next);''')
patch('w.pressure=max(130,w.pressure-46*k)', 'w.pressure=max(this.tyreChoice>=0?min(130,w.pressure):130,w.pressure-46*k)')
