# Left/right crush transfer in the public driving demo. Keep the solver in
# the shared physics block so the timed race server sees the same inputs.
patch('const Structure=(()=>{', '''// Signed isolation of the rail opposite the contact. A broad face picks
// up both rails, a point struck outside one rail can bypass the other.
// Floor and roof landings retain their separate vertical collapse model.
function railBias(x,nx,ny,nz,kind){
 const a=Math.abs;
 if(a(ny)>=Math.max(a(nx),a(nz)))return 0;
 const narrow=kind==='tree'||kind==='post'||kind==='rock'||kind==='end';
 const u=Math.min(1,Math.max(0,(a(x)-(narrow?.015:.11))/(narrow?.657:.575)));
 return Math.sign(x)*u*u*(3-2*u)
}
const Structure=(()=>{''')
patch('   const cw=(post?.48:.69)+growth*.98;', '''   const bias=railBias(x,nx,ny,nz,kind),edge=abs(bias);
   const cw=post?.42+.49*growth:.69+.98*growth;
   const run=post?.47+.46*growth:.84+.55*growth;''')
patch('    let w=patch,fold=0,bend=0;', '''    // Keep the centre of pressure on the material struck. Projecting
    // onto n alone lets a diagonal force reach through the opposite wing.
    const lateral=smooth((.51-sign(x)*X)/1.02);
    const thru=(side?dz:dx)/run;
    const near=vertical||square||broad?1:1-(post?.67:.35)*smooth(thru*thru);
    let w=patch*near*(1-.94*edge*lateral),fold=0,bend=0;''')
patch('      // Interpolate between the four crush zones. On the centreline the two\n      // front tyres see equal damage. A rear clip loads the opposite axle.', '''      // Match pressure loss and steering set to the struck axle and rail.
      const bias=normal?railBias(point[0],...normal,this.hitKind):0;''')
patch('const k=tyreLoad*weight*lerp(lerp(.055,.218,across),lerp(.29,.90,across),long);', '''const fraction=1-max(0,(i%2?-1:1)*bias);
        const k=tyreLoad*weight*fraction*long*lerp(.29,.90,across);''')
