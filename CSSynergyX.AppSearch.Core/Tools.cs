using CSSynergyX.AppSearch.Core.Entities;
using CSSynergyX.AppSearch.Core.Interfaces;
using CSSynergyX.AppSearch.Core.Services;
using FuzzySharp;
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Xml;

namespace CSSynergyX.AppSearch.Core
{
    public class Tools
    {
        private readonly IXmlService _xmlService;
        private readonly IFileService _fileService;

        public Tools()
        {
            _xmlService = new XmlService();
            _fileService = new FileService();
        }

        public List<string> GetMenuFiles()
        {
            return _fileService.GetFilesStartingWith("Menu");
        }

        public List<string> GetApplicationFiles()
        {
            return _fileService.GetFilesStartingWith("Application");
        }

        public static List<Application> GetApplications()
        {
            var tools = new Tools();
            List<string> applicationFiles = tools.GetApplicationFiles();

            List<Application> applications = new List<Application>();

            foreach (var file in applicationFiles)
            {
                try
                {
                    applications.AddRange(tools.ReadApplicationFile(file));
                }
                catch (Exception ex)
                {
                    // One broken XML file must not take down the search (or the portal page).
                    Trace.TraceWarning($"CSSynergyX.AppSearch: skipped '{file}': {ex.Message}");
                }
            }

            return applications;
        }

        /// <summary>
        /// Filters a list of applications based on fuzzy string matching against a combined title string.
        /// </summary>
        /// <param name="input">The input string to search for.</param>
        /// <param name="applications">The list of applications to filter.</param>
        /// <param name="threshold">
        /// (Optional) The minimum score required for a match (default is 55).
        /// </param>
        /// <param name="recordCount">
        /// (Optional) The maximum number of matches to return (default is 20).
        /// </param>
        /// <returns>
        /// A list of matching applications, ordered by their match score in descending order, up to the specified record count.
        /// Each application will have a 'Score' property indicating its fuzzy match score.
        /// </returns>
        /// <remarks>
        /// - The combined title for each application is created by concatenating its Title, ModuleCaption, CategoryLevel1Caption, and CategoryLevel2Caption properties.
        /// - The fuzzy matching algorithm uses the FuzzySharp library.
        /// </remarks>
        public static List<Application> GetFilteredApplication(string input, List<Application> applications, int threshold = 55, int recordCount = 20)
        {
            string query = (input ?? string.Empty).Trim().ToLowerInvariant();
            if (query.Length == 0) return new List<Application>();

            // The list is cached and shared between requests, so scores go on copies.
            return applications
                .Select(app => app.WithScore(GetScore(query, app)))
                .OrderByDescending(app => app.Score)
                .Take(recordCount)
                .ToList();
        }

        private static int GetScore(string query, Application app)
        {
            int titleScore = Fuzz.TokenSortRatio(query, app.Title.ToLowerInvariant());
            int moduleScore = Ratio(query, app.ModuleCaption);
            int category1Score = Ratio(query, app.CategoryLevel1Caption);
            int category2Score = Ratio(query, app.CategoryLevel2Caption);
            int compositeScore = Fuzz.TokenSortRatio(query, app.CompositeString.ToLowerInvariant());

            int combined = ((titleScore * 4) + moduleScore + category1Score + category2Score + (compositeScore * 3)) / 10;
            return Math.Min(combined, 100);
        }

        private static int Ratio(string query, string caption)
        {
            return string.IsNullOrEmpty(caption) ? 0 : Fuzz.Ratio(query, caption.ToLowerInvariant());
        }

        public List<Application> ReadApplicationFile(string filePath)
        {
            List<Application> applications = new List<Application>();
            XmlDocument doc = _xmlService.LoadXmlDocument(filePath);
            XmlNodeList applicationNodes = _xmlService.SelectNodes(doc, "/applications/application");

            string module = Path.GetFileName(filePath).Replace("Applications.", "").Replace(".xml", "");
            MenuIndex menu = LoadMenu(module);
            if (menu == null) return applications;

            foreach (XmlNode applicationNode in applicationNodes)
            {
                Application application = new Application
                {
                    Id = applicationNode.Attributes["id"].Value,
                    Link = _xmlService.SelectSingleNode(applicationNode, "link").InnerText,
                    Module = module,
                    ModuleCaption = menu.ModuleCaption
                };

                XmlNodeList appCaptions = _xmlService.SelectNodes(applicationNode, "title/caption");
                int index = 1;
                foreach (XmlNode caption in appCaptions)
                {
                    switch (index)
                    {
                        case 1:
                            application.TermId1 = Convert.ToInt32(caption.Attributes["id"].Value);
                            application.Caption1 = caption.InnerText;
                            break;

                        case 2:
                            application.TermId2 = Convert.ToInt32(caption.Attributes["id"].Value);
                            application.Caption2 = caption.InnerText;
                            break;

                        case 3:
                            application.TermId3 = Convert.ToInt32(caption.Attributes["id"].Value);
                            application.Caption3 = caption.InnerText;
                            break;
                    }
                    index++;
                }

                if (string.IsNullOrEmpty(application.Caption1)) continue;

                SetCategoryLevels(application, menu);

                if (string.IsNullOrEmpty(application.ModuleCaption)) continue;

                applications.Add(application);
            }

            return applications;
        }

        private MenuIndex LoadMenu(string module)
        {
            string menuFilePath = Path.Combine(_fileService.GetXmlDirectory(), $"Menu.{module}.xml");
            if (!File.Exists(menuFilePath)) return null;

            XmlDocument doc = _xmlService.LoadXmlDocument(menuFilePath);
            var menu = new MenuIndex
            {
                ModuleCaption = _xmlService.SelectSingleNode(doc, "/menu/category/title/caption")?.InnerText
            };

            foreach (XmlNode node in _xmlService.SelectNodes(doc, "//application[@id]"))
            {
                string id = node.Attributes["id"].Value;
                if (!menu.Applications.ContainsKey(id)) menu.Applications.Add(id, node);
            }

            return menu;
        }

        private void SetCategoryLevels(Application application, MenuIndex menu)
        {
            XmlNode element;
            if (!menu.Applications.TryGetValue(application.Id, out element)) return;

            // application -> applications -> category (level 2) -> categories -> category (level 1)
            XmlNode level2 = element.ParentNode?.ParentNode;
            XmlNode level1 = level2?.ParentNode?.ParentNode;

            XmlNode caption2 = level2?.SelectSingleNode("title/caption");
            if (caption2 != null)
            {
                application.CategoryLevel2 = level2.Attributes["id"]?.Value;
                application.CategoryLevel2Caption = level2.SelectSingleNode("title").InnerText.Replace(":", " ");
                application.CategoryLevel2TermId = Convert.ToInt32(caption2.Attributes["id"]?.Value);
            }

            XmlNode caption1 = level1?.SelectSingleNode("title/caption");
            if (caption1 != null)
            {
                application.CategoryLevel1 = level1.Attributes["id"]?.Value;
                application.CategoryLevel1Caption = caption1.InnerText;
                application.CategoryLevel1TermId = Convert.ToInt32(caption1.Attributes["id"]?.Value);
            }
        }

        private sealed class MenuIndex
        {
            public string ModuleCaption;
            public readonly Dictionary<string, XmlNode> Applications = new Dictionary<string, XmlNode>();
        }
    }
}