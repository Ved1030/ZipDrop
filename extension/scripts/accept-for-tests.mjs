export async function acceptForTests(context,worker){
  const page=await context.newPage();
  try{
    const base=new URL(worker.url());
    await page.goto(base.protocol+'//'+base.host+'/sidepanel.html');
    await page.getByRole('checkbox',{name:'I agree to the Privacy Policy.'}).check();
    await page.getByRole('checkbox',{name:'I agree to the Terms of Use.'}).check();
    await page.getByRole('button',{name:'Agree & Continue'}).click();
    await page.getByRole('navigation').getByRole('button',{name:'Share',exact:true}).waitFor();
  }finally{await page.close();}
}
