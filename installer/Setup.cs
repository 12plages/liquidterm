using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace LiquidTermSetup
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm());
        }
    }

    public class SetupForm : Form
    {
        [DllImport("user32.dll")]
        private static extern bool ReleaseCapture();
        [DllImport("user32.dll")]
        private static extern int SendMessage(IntPtr hWnd, int Msg, int wParam, int lParam);

        private TextBox txtDir;
        private CheckBox chkDesktop;
        private CheckBox chkPath;
        private Panel progressFill;
        private Label lblStatus;
        private Button btnInstall;

        public SetupForm()
        {
            Text = "LiquidTerm — Obsidian Edition Setup";
            Size = new Size(580, 410);
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.None;
            BackColor = Color.FromArgb(8, 9, 13);
            ForeColor = Color.FromArgb(241, 243, 247);
            Padding = new Padding(1);

            Paint += (s, e) =>
            {
                using (var pen = new Pen(Color.FromArgb(46, 52, 66), 1))
                    e.Graphics.DrawRectangle(pen, 0, 0, Width - 1, Height - 1);
            };

            // Draggable top bar
            var header = new Panel
            {
                Dock = DockStyle.Top,
                Height = 46,
                BackColor = Color.FromArgb(13, 15, 20)
            };
            header.MouseDown += (s, e) =>
            {
                if (e.Button == MouseButtons.Left)
                {
                    ReleaseCapture();
                    SendMessage(Handle, 0xA1, 0x2, 0);
                }
            };
            Controls.Add(header);

            var badge = new Label
            {
                Text = ">_",
                Font = new Font("Consolas", 10, FontStyle.Bold),
                BackColor = Color.FromArgb(228, 231, 239),
                ForeColor = Color.FromArgb(8, 9, 13),
                TextAlign = ContentAlignment.MiddleCenter,
                Location = new Point(18, 12),
                Size = new Size(24, 22)
            };
            header.Controls.Add(badge);

            var hdrTitle = new Label
            {
                Text = "LIQUIDTERM SETUP",
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                ForeColor = Color.FromArgb(228, 231, 239),
                Location = new Point(52, 15),
                AutoSize = true
            };
            header.Controls.Add(hdrTitle);

            var btnClose = new Button
            {
                Text = "✕",
                Location = new Point(536, 8),
                Size = new Size(34, 30),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.Transparent,
                ForeColor = Color.FromArgb(154, 162, 178)
            };
            btnClose.FlatAppearance.BorderSize = 0;
            btnClose.Click += (s, e) => Close();
            header.Controls.Add(btnClose);

            // Hero
            var title = new Label
            {
                Text = "LiquidTerm — Obsidian Edition",
                Font = new Font("Segoe UI", 18, FontStyle.Bold),
                Location = new Point(32, 68),
                AutoSize = true
            };
            Controls.Add(title);

            var sub = new Label
            {
                Text = "by busyamessenger  •  Rust ConPTY + Obsidian AI Agent (DeepSeek Harness Loop)",
                Font = new Font("Segoe UI", 9.5f),
                ForeColor = Color.FromArgb(148, 156, 174),
                Location = new Point(34, 106),
                AutoSize = true
            };
            Controls.Add(sub);

            var lblDir = new Label
            {
                Text = "ПАПКА УСТАНОВКИ",
                Font = new Font("Segoe UI", 8.5f, FontStyle.Bold),
                ForeColor = Color.FromArgb(120, 128, 148),
                Location = new Point(34, 150),
                AutoSize = true
            };
            Controls.Add(lblDir);

            txtDir = new TextBox
            {
                Text = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "Programs",
                    "LiquidTerm"
                ),
                Location = new Point(34, 172),
                Size = new Size(412, 28),
                Font = new Font("Consolas", 9.5f),
                BackColor = Color.FromArgb(17, 19, 25),
                ForeColor = Color.White,
                BorderStyle = BorderStyle.FixedSingle
            };
            Controls.Add(txtDir);

            var btnBrowse = new Button
            {
                Text = "Обзор...",
                Location = new Point(454, 171),
                Size = new Size(92, 26),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(24, 27, 36),
                ForeColor = Color.White
            };
            btnBrowse.FlatAppearance.BorderColor = Color.FromArgb(48, 54, 69);
            btnBrowse.Click += (s, e) =>
            {
                using (var dlg = new FolderBrowserDialog())
                {
                    if (dlg.ShowDialog() == DialogResult.OK)
                        txtDir.Text = dlg.SelectedPath;
                }
            };
            Controls.Add(btnBrowse);

            chkDesktop = new CheckBox
            {
                Text = "Создать ярлык на Рабочем столе",
                Checked = true,
                Location = new Point(34, 216),
                AutoSize = true
            };
            Controls.Add(chkDesktop);

            chkPath = new CheckBox
            {
                Text = "Добавить LiquidTerm в PATH (запуск командой liquidterm)",
                Checked = true,
                Location = new Point(34, 246),
                AutoSize = true
            };
            Controls.Add(chkPath);

            // Custom sleek progress track
            var track = new Panel
            {
                Location = new Point(34, 294),
                Size = new Size(512, 6),
                BackColor = Color.FromArgb(26, 30, 40)
            };
            Controls.Add(track);

            progressFill = new Panel
            {
                Location = new Point(0, 0),
                Size = new Size(0, 6),
                BackColor = Color.FromArgb(228, 231, 239)
            };
            track.Controls.Add(progressFill);

            lblStatus = new Label
            {
                Text = "Готово к автономной установке",
                ForeColor = Color.FromArgb(148, 156, 174),
                Location = new Point(34, 310),
                AutoSize = true
            };
            Controls.Add(lblStatus);

            btnInstall = new Button
            {
                Text = "Установить и запустить",
                Location = new Point(356, 344),
                Size = new Size(190, 38),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(228, 231, 239),
                ForeColor = Color.FromArgb(8, 9, 13),
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold)
            };
            btnInstall.FlatAppearance.BorderSize = 0;
            btnInstall.Click += OnInstallClick;
            Controls.Add(btnInstall);
        }

        private void SetProgress(int percent, string text)
        {
            progressFill.Width = (int)(512 * (percent / 100.0));
            lblStatus.Text = text;
            Application.DoEvents();
        }

        private void OnInstallClick(object sender, EventArgs e)
        {
            btnInstall.Enabled = false;
            try
            {
                string targetDir = txtDir.Text.Trim();
                SetProgress(20, "Подготовка директории...");
                Directory.CreateDirectory(targetDir);
                string dest = Path.Combine(targetDir, "liquidterm.exe");

                SetProgress(45, "Распаковка LiquidTerm...");
                using (Stream res = Assembly.GetExecutingAssembly().GetManifestResourceStream("liquidterm.exe"))
                {
                    if (res != null)
                    {
                        using (var fs = File.Create(dest))
                            res.CopyTo(fs);
                    }
                    else
                    {
                        string fallback = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "target", "release", "liquidterm.exe"));
                        File.Copy(fallback, dest, true);
                    }
                }

                SetProgress(75, "Создание ярлыков Windows...");
                string ps = string.Format(
                    "$w=New-Object -ComObject WScript.Shell; " +
                    "$s=$w.CreateShortcut([IO.Path]::Combine($env:APPDATA,'Microsoft\\Windows\\Start Menu\\Programs\\LiquidTerm.lnk')); " +
                    "$s.TargetPath='{0}'; $s.WorkingDirectory='{1}'; $s.Save();",
                    dest.Replace("'", "''"),
                    targetDir.Replace("'", "''")
                );
                if (chkDesktop.Checked)
                {
                    ps += string.Format(
                        " $d=$w.CreateShortcut([IO.Path]::Combine([Environment]::GetFolderPath('Desktop'),'LiquidTerm.lnk')); " +
                        "$d.TargetPath='{0}'; $d.WorkingDirectory='{1}'; $d.Save();",
                        dest.Replace("'", "''"),
                        targetDir.Replace("'", "''")
                    );
                }
                Process.Start(new ProcessStartInfo("powershell", "-NoProfile -Command \"" + ps + "\"")
                {
                    CreateNoWindow = true,
                    UseShellExecute = false
                }).WaitForExit();

                if (chkPath.Checked)
                {
                    string userPath = Environment.GetEnvironmentVariable("Path", EnvironmentVariableTarget.User) ?? "";
                    if (userPath.IndexOf(targetDir, StringComparison.OrdinalIgnoreCase) < 0)
                        Environment.SetEnvironmentVariable("Path", userPath + ";" + targetDir, EnvironmentVariableTarget.User);
                }

                SetProgress(100, "Установка завершена!");
                Process.Start(dest);
                Close();
            }
            catch (Exception ex)
            {
                btnInstall.Enabled = true;
                MessageBox.Show("Ошибка установки: " + ex.Message, "LiquidTerm Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }
}
